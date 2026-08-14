import * as THREE from 'three'
import type { SceneContext } from '@hvac/engine'
import {
  FLEX_BROKEN,
  FLEX_MOUTH,
  FLEX_PIVOT,
  FLEX_RESEAT_SECONDS,
} from './scene.config'

const FLEX_NAME = 'flex_3'
const CAP_NAME = 'cap_3'

/**
 * Whether the takeoff plate is hidden while the duct is off it. The lifted duct
 * and the air pouring out of it already say "disconnected"; the missing plate is
 * the extra tell that makes bedroom 2's takeoff look wrong next to bedroom 1's.
 * Flip to false to leave the plate in place throughout.
 */
const HIDE_CAP_WHILE_OFF = true

const smoothstep = (t: number) => t * t * (3 - 2 * t)

/** Which way the duct points at its mouth, from the last two centreline rings:
 *  (0.069, 3.239, 0.714) − (0.240, 3.328, 0.749), normalised. Air leaving the
 *  loose end travels this way — down and back along the duct's own axis. */
const MOUTH_DIR = new THREE.Vector3(-0.171, -0.089, -0.035).normalize()

export interface FlexApi {
  /** Seats the duct back on the takeoff. Idempotent while it is swinging. */
  connect: () => void
  /** Swings it the other way from where it is now. */
  toggle: () => void
  /** True only once it is fully seated — not while it is still swinging. */
  isConnected: () => boolean
  /** True once it has fully swung clear. Deliberately not `!isConnected()`,
   *  which would also be true mid-swing. */
  isDisconnected: () => boolean
  /**
   * The loose mouth in world space, and the way it is pointing — what the leak
   * pours out of. Null until the model has loaded.
   *
   * CONTRACT: called every frame — the vectors are live, do not hold on to them.
   */
  mouth: () => { position: THREE.Vector3; direction: THREE.Vector3 } | null
}

/**
 * Owns the disconnected branch duct. Same shape as the damper and the wardrobe
 * in the other levels — the engine only ever sees connect()/toggle() and a
 * boolean back, and never learns there is a duct involved.
 *
 * ── Why a pivot group ────────────────────────────────────────────────────────
 * A flex that comes off a takeoff is still buried in the plenum at its other
 * end, so the duct swings about that buried end, not about the joint. flex_3's
 * own origin is neither: it sits at (0.814, 3.355, 1.263), roughly mid-span. So
 * rather than have the GLB re-authored, the level parents the duct to a group
 * standing at the plenum end and turns that. Object3D.attach() preserves the
 * duct's world transform across the reparent, so nothing moves at load.
 */
export function createFlex(ctx: SceneContext): FlexApi {
  let pivot: THREE.Group | null = null
  let cap: THREE.Object3D | null = null
  /** The seated mouth, carried along by the pivot so it tracks the swing. */
  let mouthMarker: THREE.Object3D | null = null

  let off = 1 // 1 = swung clear of the takeoff, 0 = seated on it
  let target = 1

  // The GLB loads asynchronously, so keep retrying until the nodes show up.
  const resolve = () => {
    if (pivot) return
    const duct = ctx.scene.getObjectByName(FLEX_NAME)
    if (!duct) return

    pivot = new THREE.Group()
    pivot.name = 'flex_3_pivot'
    pivot.position.set(FLEX_PIVOT.x, FLEX_PIVOT.y, FLEX_PIVOT.z)
    ctx.scene.add(pivot)
    pivot.attach(duct) // keeps the duct exactly where the model put it

    // A stand-in for the mouth, riding under the pivot so its world position
    // follows the swing without anyone having to redo the maths.
    mouthMarker = new THREE.Object3D()
    mouthMarker.position.set(
      FLEX_MOUTH.x - FLEX_PIVOT.x,
      FLEX_MOUTH.y - FLEX_PIVOT.y,
      FLEX_MOUTH.z - FLEX_PIVOT.z,
    )
    pivot.add(mouthMarker)

    cap = ctx.scene.getObjectByName(CAP_NAME) ?? null
    apply() // the level opens with the duct already off
  }

  /** Puts the swing on screen at its current progress. */
  const apply = () => {
    if (!pivot) return
    const eased = smoothstep(off)
    pivot.rotation.set(0, FLEX_BROKEN.swingY * eased, FLEX_BROKEN.tiltZ * eased)
    if (cap && HIDE_CAP_WHILE_OFF) cap.visible = off <= 0
  }

  ctx.onFrame((dt) => {
    resolve()
    if (off === target || !pivot) return
    const step = dt / FLEX_RESEAT_SECONDS
    off = target > off ? Math.min(target, off + step) : Math.max(target, off - step)
    apply()
  })

  const position = new THREE.Vector3()
  const direction = new THREE.Vector3()
  const spin = new THREE.Quaternion()

  return {
    connect: () => {
      resolve()
      target = 0
    },
    toggle: () => {
      resolve()
      target = target === 0 ? 1 : 0
    },
    isConnected: () => off <= 0,
    isDisconnected: () => off >= 1,
    mouth: () => {
      if (!mouthMarker || !pivot) return null
      mouthMarker.getWorldPosition(position)
      direction.copy(MOUTH_DIR).applyQuaternion(pivot.getWorldQuaternion(spin))
      return { position, direction }
    },
  }
}
