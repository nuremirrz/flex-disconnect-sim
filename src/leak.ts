import * as THREE from 'three'
import type { SceneContext } from '@hvac/engine'
import type { FlexApi } from './flex'
import { ATTIC_DECK_Y, FLEX_MOUTH_RADIUS } from './scene.config'

// Particles in the pool. How many are drawn is what varies with the flow, via
// the geometry's draw range.
const POOL = 120
// How far a particle travels before it is recycled to the mouth, in metres.
const REACH = 1.1
// Flow that saturates the plume, in m/s.
const FLOW_FULL = 3
// Metres travelled per second, per m/s of flow.
const SPEED = 0.55
// How wide the plume has spread by the end of its reach, in metres. Starting at
// the mouth's own radius and opening out to this makes a cone rather than a
// column, which is what conditioned air dumping into an attic actually looks
// like.
const SPREAD_END = 0.42
// How far the plume has sagged by the end of its reach, in metres. Applied on
// the square of the distance travelled, so it leaves the mouth along the duct's
// axis and falls away from it — a jet losing itself into the attic rather than a
// laser pointer. It also pulls the plume clear of the pipework running past at
// this height, which a straight axial jet reads as coming out of.
const DROOP_END = 0.3

const PARTICLE_COLOR = 0xbcd7ff
const PARTICLE_SIZE = 0.04
const PARTICLE_OPACITY = 0.5

/**
 * The air the disconnected branch is losing into the attic: a cone of particles
 * pouring out of the duct's loose mouth. Deliberately the same colour and
 * material as the engine's register streams, so it reads as the same
 * conditioned air — just going somewhere nobody is paying to heat.
 *
 * Unlike a register stream, the source moves: the mouth swings as the duct is
 * put back, so the origin and axis are re-read from the prop every frame rather
 * than resolved once. When the branch is reconnected `flow` falls to zero and
 * the plume disappears on its own.
 */
export function createLeak(
  ctx: SceneContext,
  flex: FlexApi,
  flow: () => number,
): void {
  const positions = new Float32Array(POOL * 3)
  /** How far along REACH each particle is, 0…1. */
  const progress = new Float32Array(POOL)
  /** Where in the mouth's circle each particle set off, as a unit disc offset. */
  const offsetU = new Float32Array(POOL)
  const offsetV = new Float32Array(POOL)

  const reseed = (i: number) => {
    // Uniform over the disc: sqrt keeps particles from bunching at the centre.
    const angle = Math.random() * Math.PI * 2
    const radius = Math.sqrt(Math.random())
    offsetU[i] = Math.cos(angle) * radius
    offsetV[i] = Math.sin(angle) * radius
  }
  for (let i = 0; i < POOL; i++) {
    progress[i] = i / POOL // staggered, so the plume starts already full
    reseed(i)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: PARTICLE_COLOR,
      size: PARTICLE_SIZE,
      sizeAttenuation: true,
      transparent: true,
      opacity: PARTICLE_OPACITY,
      depthWrite: false, // so particles never punch holes in each other
    }),
  )
  points.frustumCulled = false
  points.renderOrder = 1
  points.visible = false
  ctx.scene.add(points)

  const u = new THREE.Vector3()
  const v = new THREE.Vector3()
  const helper = new THREE.Vector3()

  ctx.onFrame((dt) => {
    const rate = flow()
    const mouth = rate > 0 ? flex.mouth() : null
    if (!mouth) {
      points.visible = false
      return
    }
    points.visible = true

    // Two axes across the plume, rebuilt each frame because the mouth turns as
    // the duct swings back.
    const dir = mouth.direction
    helper.set(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0)
    u.crossVectors(dir, helper).normalize()
    v.crossVectors(dir, u).normalize()

    // Density and speed both follow the leak's size, so a branch losing a lot
    // looks busier than one losing a little.
    const intensity = Math.min(1, rate / FLOW_FULL)
    const active = Math.max(1, Math.round(intensity * POOL))
    geometry.setDrawRange(0, active)

    // Capped so one long frame cannot fling a particle past the reach — it
    // wraps at most once per frame.
    const step = Math.min(0.5, (rate * SPEED * dt) / REACH)
    const origin = mouth.position
    for (let i = 0; i < active; i++) {
      progress[i] += step
      if (progress[i] > 1) {
        progress[i] %= 1
        reseed(i)
      }
      const t = progress[i]
      const travelled = t * REACH
      // Opens from the mouth's own radius out to SPREAD_END.
      const spread = FLEX_MOUTH_RADIUS + (SPREAD_END - FLEX_MOUTH_RADIUS) * t
      const droop = DROOP_END * t * t
      const j = i * 3
      positions[j] =
        origin.x + dir.x * travelled + (u.x * offsetU[i] + v.x * offsetV[i]) * spread
      // Clamped to the deck: the mouth hangs a couple of hand-widths above the
      // boards, so without this the plume would sink straight through them and
      // rain into the bedroom below — which is the one place this air is not
      // going.
      positions[j + 1] = Math.max(
        ATTIC_DECK_Y,
        origin.y + dir.y * travelled + (u.y * offsetU[i] + v.y * offsetV[i]) * spread - droop,
      )
      positions[j + 2] =
        origin.z + dir.z * travelled + (u.z * offsetU[i] + v.z * offsetV[i]) * spread
    }
    geometry.attributes.position.needsUpdate = true
  })
}
