import { activeCameraPreset, type ReadingTaker, type SceneContext } from '@hvac/engine'

export interface ReadingsApi {
  /** True once a reading has been taken at this station. */
  takenAt: (preset: string) => boolean
  /** True while the last reading taken at this station was inside the band. */
  healthyAt: (preset: string) => boolean
}

/**
 * Remembers which station each reading was taken at, and whether it came back
 * healthy.
 *
 * The engine latches two facts of its own — "a reading has been taken" and "a
 * reading came back healthy" — which is all a level with one place to measure
 * needs. This one has two, and its reference register is healthy by design, so
 * both latches fire on the very first reading: the checklist would tick
 * "measure both registers" having measured one, and "re-check the airflow"
 * before anything had been fixed to re-check. Neither is a bug in the engine —
 * it cannot tell one register from another, and it should not have to.
 *
 * So the level keeps its own record, per station. A reading is on display when
 * the step is a measuring one and the HUD is no longer offering to take it; the
 * station it belongs to is wherever the camera is. That is a standing condition
 * rather than an event, so it holds for as long as the reading is up and any one
 * frame in that window records it — which matters, because a frame loop can be
 * throttled to almost nothing when the tab is in the background, and an
 * edge-triggered version quietly misses readings taken in the gap.
 */
export function createReadings(
  ctx: SceneContext,
  hud: ReadingTaker,
  reading: () => number,
  inNorm: (value: number) => boolean,
  isMeasuring: () => boolean,
): ReadingsApi {
  const taken = new Set<string>()
  const healthy = new Set<string>()

  ctx.onFrame(() => {
    if (!isMeasuring() || hud.canTakeReading()) return
    const at = activeCameraPreset()
    if (!at) return
    taken.add(at)
    // The latest reading at a station replaces the last, so undoing the fix and
    // measuring again un-ticks the row rather than leaving it stale.
    if (inNorm(reading())) healthy.add(at)
    else healthy.delete(at)
  })

  return {
    takenAt: (preset) => taken.has(preset),
    healthyAt: (preset) => healthy.has(preset),
  }
}
