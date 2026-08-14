import * as THREE from 'three'
import type { SceneContext } from '@hvac/engine'
import {
  PINCH_RELEASE_SECONDS,
  PINCH_SEGMENT,
  PINCH_SHAPE,
  PLENUM_SEAT,
} from './scene.config'

const FLEX_NAME = 'flex_3'

const smoothstep = (t: number) => t * t * (3 - 2 * t)

export interface PinchApi {
  /** Works the crush out of the duct. Idempotent while it is springing back. */
  free: () => void
  /** Puts it the other way from where it is now. */
  toggle: () => void
  /** Whether the duct is still out of shape at all — true right up until it has
   *  fully sprung back, so a flow waiting on the repair does not move on
   *  half-way through it. */
  isPinched: () => boolean
  /** Whether it is fully round again. */
  isFree: () => boolean
}

/**
 * Owns the crushed stretch of duct where the branch leaves the plenum.
 *
 * ── Why the mesh itself is deformed ──────────────────────────────────────────
 * There is nothing in the model to move for this fault. The plenum is the part
 * both branches are plugged into, so it cannot be slid along the duct to look
 * like it is sitting on it, and the house has no loose crate to drop there
 * either. What is being shown is the duct's own section going oval, so that is
 * what this changes: the last two centreline rings before the collar are
 * squashed in place.
 *
 * The work happens once, at load. Two vertex arrays are kept — the duct as
 * authored and the duct crushed — and every frame the live attribute is just a
 * blend between them, so freeing the duct is one number moving from 1 to 0 and
 * nothing has to be recomputed or undone.
 *
 * Geometry space is deliberate: the duct also swings on a pivot for the other
 * fault, and vertex positions are untouched by that. The two faults can be
 * present, and repaired, in either order without interfering.
 */
export function createPinch(ctx: SceneContext): PinchApi {
  let mesh: THREE.Mesh | null = null
  let positions: THREE.BufferAttribute | null = null
  let normals: THREE.BufferAttribute | null = null
  let round: Float32Array | null = null
  let crushed: Float32Array | null = null
  let roundNormals: Float32Array | null = null
  let crushedNormals: Float32Array | null = null

  let amount = 1 // 1 = fully crushed, 0 = back to round
  let target = 1

  const resolve = () => {
    if (mesh) return
    const node = ctx.scene.getObjectByName(FLEX_NAME)
    if (!node) return
    // The duct may arrive as a Mesh or, if the GLB split it by material, as a
    // group holding one — take the first thing with geometry either way.
    const meshes: THREE.Mesh[] = []
    node.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) meshes.push(child as THREE.Mesh)
    })
    const found = meshes[0]
    if (!found) return

    mesh = found
    positions = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    normals = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute

    // The crush is worked out on the duct as authored, then both shapes get the
    // same end pushed into the plenum. Doing it in that order keeps the seating
    // a plain translation, so it cannot change how hard the crush reads.
    const authored = Float32Array.from(positions.array)
    round = seatIntoPlenum(authored)
    crushed = seatIntoPlenum(buildCrushed(authored))

    // Shading has to follow the shape, but the duct's own normals are authored —
    // recomputing them in place would throw those away and leave the duct
    // creased even after it is round again. So the crushed shape gets its
    // normals worked out once, on a throwaway copy, and the two sets are blended
    // exactly like the positions. At rest the authored ones come back untouched.
    roundNormals = Float32Array.from(normals.array)
    const scratch = new THREE.BufferGeometry()
    scratch.setIndex(mesh.geometry.getIndex())
    scratch.setAttribute('position', new THREE.BufferAttribute(crushed, 3))
    scratch.computeVertexNormals()
    crushedNormals = Float32Array.from(
      (scratch.getAttribute('normal') as THREE.BufferAttribute).array,
    )
    scratch.dispose()

    apply()
  }

  /** The duct's own axis where it meets the plenum, and the ring it ends on. */
  const endAxis = new THREE.Vector3(
    PLENUM_SEAT.to.x - PLENUM_SEAT.from.x,
    PLENUM_SEAT.to.y - PLENUM_SEAT.from.y,
    PLENUM_SEAT.to.z - PLENUM_SEAT.from.z,
  ).normalize()
  const endRing = new THREE.Vector3(PLENUM_SEAT.to.x, PLENUM_SEAT.to.y, PLENUM_SEAT.to.z)

  /**
   * Pushes the last stretch of the duct on into the plenum, so its open end
   * finishes inside the box instead of stopping in the plane of its face. See
   * PLENUM_SEAT — this is a fix for how the model was built, not part of either
   * fault, which is why every shape gets it.
   */
  const seatIntoPlenum = (source: Float32Array): Float32Array => {
    const out = Float32Array.from(source)
    const v = new THREE.Vector3()
    for (let i = 0; i < source.length; i += 3) {
      v.set(source[i], source[i + 1], source[i + 2])
      // Distance back along the duct from the ring it ends on; 0 at the end,
      // negative behind it.
      const behind = -v.sub(endRing).dot(endAxis)
      if (behind >= PLENUM_SEAT.reach) continue
      const push = PLENUM_SEAT.depth * smoothstep(1 - Math.max(0, behind) / PLENUM_SEAT.reach)
      out[i] += endAxis.x * push
      out[i + 1] += endAxis.y * push
      out[i + 2] += endAxis.z * push
    }
    return out
  }

  /** The duct as it looks with the crush fully bitten in. */
  const buildCrushed = (source: Float32Array): Float32Array => {
    const out = Float32Array.from(source)

    const from = new THREE.Vector3(PINCH_SEGMENT.from.x, PINCH_SEGMENT.from.y, PINCH_SEGMENT.from.z)
    const to = new THREE.Vector3(PINCH_SEGMENT.to.x, PINCH_SEGMENT.to.y, PINCH_SEGMENT.to.z)
    // The duct's own axis through the crush, and two axes across it: `side` runs
    // horizontally, `up` is what the crush closes. Squashing along the duct's
    // axes rather than the world's keeps the oval square to the duct however it
    // happens to be running.
    const axis = to.clone().sub(from).normalize()
    const side = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 1, 0)).normalize()
    const up = new THREE.Vector3().crossVectors(side, axis).normalize()
    const middle = from.clone().add(to).multiplyScalar(0.5)

    const v = new THREE.Vector3()
    const offset = new THREE.Vector3()
    for (let i = 0; i < source.length; i += 3) {
      v.set(source[i], source[i + 1], source[i + 2])

      // How much of the crush this vertex gets: full in the middle of the
      // stretch, nothing beyond the falloff, eased in between so the duct
      // necks down into it instead of stepping.
      const along = v.clone().sub(middle).dot(axis)
      const reach = 1 - Math.min(1, Math.abs(along) / PINCH_SHAPE.falloff)
      if (reach <= 0) continue
      const bite = smoothstep(reach)

      // Rebuild the vertex from its distance along the duct and its offset
      // across it, with the across-part squashed.
      offset.copy(v).sub(middle)
      const dAxis = offset.dot(axis)
      const dSide = offset.dot(side)
      const dUp = offset.dot(up)
      const sideScale = 1 + (PINCH_SHAPE.widen - 1) * bite
      const upScale = 1 + (PINCH_SHAPE.flatten - 1) * bite

      out[i] = middle.x + axis.x * dAxis + side.x * dSide * sideScale + up.x * dUp * upScale
      out[i + 1] = middle.y + axis.y * dAxis + side.y * dSide * sideScale + up.y * dUp * upScale
      out[i + 2] = middle.z + axis.z * dAxis + side.z * dSide * sideScale + up.z * dUp * upScale
    }
    return out
  }

  /** Writes the blend between round and crushed into the live attributes. */
  const apply = () => {
    if (!positions || !normals || !round || !crushed || !roundNormals || !crushedNormals) return
    const eased = smoothstep(amount)

    const livePositions = positions.array as Float32Array
    for (let i = 0; i < livePositions.length; i++) {
      livePositions[i] = round[i] + (crushed[i] - round[i]) * eased
    }
    positions.needsUpdate = true

    const liveNormals = normals.array as Float32Array
    for (let i = 0; i < liveNormals.length; i += 3) {
      const x = roundNormals[i] + (crushedNormals[i] - roundNormals[i]) * eased
      const y = roundNormals[i + 1] + (crushedNormals[i + 1] - roundNormals[i + 1]) * eased
      const z = roundNormals[i + 2] + (crushedNormals[i + 2] - roundNormals[i + 2]) * eased
      // Interpolating two unit vectors shortens the result, so renormalise —
      // a short normal darkens the surface it belongs to.
      const length = Math.hypot(x, y, z) || 1
      liveNormals[i] = x / length
      liveNormals[i + 1] = y / length
      liveNormals[i + 2] = z / length
    }
    normals.needsUpdate = true
  }

  ctx.onFrame((dt) => {
    resolve()
    if (amount === target || !mesh) return
    const step = dt / PINCH_RELEASE_SECONDS
    amount = target > amount ? Math.min(target, amount + step) : Math.max(target, amount - step)
    apply()
  })

  return {
    free: () => {
      resolve()
      target = 0
    },
    toggle: () => {
      resolve()
      target = target === 0 ? 1 : 0
    },
    isPinched: () => amount > 0,
    isFree: () => amount <= 0,
  }
}
