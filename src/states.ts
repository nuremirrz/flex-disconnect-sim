import {
  activeCameraPreset,
  type AirflowConfig,
  type AirflowVisual,
  type ClickTarget,
  type HudProgressBase,
  type InspectApi,
  type ReadingTaker,
  type StateConfig,
  type TaskConfig,
  type Tool,
} from '@hvac/engine'
import type { FlexApi } from './flex'
import type { PinchApi } from './pinch'
import { PLENUM } from './scene.config'

/**
 * The healthy band, in m/s. What the device reads is createReading() below: 2.5
 * in bedroom 1 throughout, and 1.25 → 1.75 → 2.5 in bedroom 2 as its branch is
 * put right one fault at a time. Above the band would count as a fault too.
 */
export const AIRFLOW: AirflowConfig = { normMin: 2, normMax: 3.5 }

/** Whether a reading counts as good. Shared by the flow and the checklist. */
export const inNorm = (value: number): boolean =>
  value >= AIRFLOW.normMin && value <= AIRFLOW.normMax

/**
 * What bedroom 2 gets, in m/s, for each state its branch can be in.
 *
 * The branch has two things wrong with it and they stack, which is the whole
 * shape of this problem: clearing one moves the needle without fixing the room,
 * and the reading is what says so. Written out per combination rather than as
 * factors multiplied together, because the four numbers are what the level is
 * actually teaching and they should be legible here, not derived.
 *
 * Off the takeoff, the duct has not fallen away entirely — its mouth is lifted
 * clear and swung aside but still hangs over the boot, so some air tips in on
 * its way past. That is why the room is uncomfortable rather than dead: the
 * fault that gets lived with for a year, not the one called in on day one.
 */
const FLOW_HEALTHY = 2.5
/** Off the takeoff and crushed at the plenum — half the norm, where we start. */
const FLOW_BOTH_FAULTS = 1.25
/** Seated, but still strangled where it leaves the plenum. */
const FLOW_PINCHED = 1.75
/** Round again, but the mouth still off its takeoff. */
const FLOW_LOOSE = 1.5

export type GameState =
  | 'brief'
  | 'measure_ref'
  | 'goto_bedroom2'
  | 'measure_bedroom2'
  | 'goto_attic'
  | 'find_disconnect'
  | 'reconnect'
  | 'remeasure'
  | 'back_to_attic'
  | 'find_pinch'
  | 'free_pinch'
  | 'final_check'
  | 'complete'

/**
 * What the player has actually done, independent of where the guided flow sits.
 *
 * The engine's own two latches come in on HudProgressBase, but this level does
 * not use them: with two registers and a healthy reference, both fire on the
 * first reading. See readings.ts for what fills these in instead.
 */
export interface TaskProgress extends HudProgressBase {
  flexConnected: boolean
  /** The crush at the plenum has been worked out of the duct. */
  pinchFreed: boolean
  /** A reading has been taken at both registers, not just one. */
  bothMeasured: boolean
  /** The last reading at bedroom 2 came back inside the band. */
  bedroom2Healthy: boolean
}

/** A supply register: its node in the GLB, the station framing it, its airflow. */
interface Register {
  node: string
  preset: string
  flow: () => number
}

/**
 * How much air each register passes right now — the level's single source of
 * truth, feeding the device, the visible streams and the attic leak, so none of
 * the three can disagree with the others.
 *
 * Bedroom 1 hangs off its own branch and is untouched by any of this: it is the
 * reference the diagnosis is made against, so it reads healthy throughout.
 */
export function createRegisters(flex: FlexApi, pinch: PinchApi): Register[] {
  return [
    {
      node: 'supply_bedroom1',
      preset: 'bedroom1',
      flow: () => FLOW_HEALTHY,
    },
    {
      node: 'supply_bedroom2',
      preset: 'bedroom2',
      flow: () => {
        if (!flex.isConnected()) return pinch.isPinched() ? FLOW_BOTH_FAULTS : FLOW_LOOSE
        return pinch.isPinched() ? FLOW_PINCHED : FLOW_HEALTHY
      },
    },
  ]
}

/** Both faults cleared — the branch is doing its job. */
export const createIsFixed = (flex: FlexApi, pinch: PinchApi) => (): boolean =>
  flex.isConnected() && pinch.isFree()

/** What the device reads: the flow at whichever register the camera is at. */
export function createReading(registers: readonly Register[]): () => number {
  return () => registers.find((r) => r.preset === activeCameraPreset())?.flow() ?? FLOW_HEALTHY
}

/** Visible streams at both registers, off the same flows. */
export function createAirflowConfig(registers: readonly Register[]): AirflowVisual[] {
  return registers.map((r) => ({ objectName: r.node, flow: r.flow }))
}

/**
 * What the attic is being given, in m/s: the air bedroom 2 is not getting,
 * while there is an open duct mouth for it to come out of. Derived from the
 * register's own flow rather than written down a second time, so tuning the
 * readings moves the plume with them.
 *
 * Once the duct is seated there is nowhere for air to escape, so the plume stops
 * whatever else is still wrong with the branch. The crush starves the room
 * without giving the attic anything, which is exactly why the second fault has
 * to be found by measuring rather than by spotting it.
 */
export function createLeakFlow(registers: readonly Register[], flex: FlexApi): () => number {
  const bedroom2 = registers.find((r) => r.preset === 'bedroom2')
  return () => (flex.isConnected() ? 0 : FLOW_HEALTHY - (bedroom2?.flow() ?? FLOW_HEALTHY))
}

// The checklist is keyed to real accomplishments, not the flow's position, so a
// task done out of order — e.g. seating the duct before ever measuring — still
// ticks the moment it actually happens.
export const TASKS: TaskConfig<TaskProgress>[] = [
  { taskKey: 'task.measure', done: (p) => p.bothMeasured },
  { taskKey: 'task.reconnect', done: (p) => p.flexConnected },
  { taskKey: 'task.free_pinch', done: (p) => p.pinchFreed },
  { taskKey: 'task.remeasure', done: (p) => p.bedroom2Healthy },
]

/**
 * Ordered flow for Problem 4 (disconnected flex duct). The diagnosis is a
 * comparison followed by a trip: bedroom 1 reads normal, bedroom 2 reads half,
 * and since both rooms are fed from the same plenum the difference can only have
 * happened between the plenum and bedroom 2 — which is a reason to go up into
 * the attic and look at that branch.
 *
 * And then the branch turns out to have two things wrong with it. Seating the
 * duct brings the room from 1.25 to 1.75 m/s, which is better and still not the
 * norm, and the only way to learn that is to go back down and measure. That is
 * the lesson the second half is here for: the repair is not finished when the
 * obvious fault is fixed, it is finished when the number says so.
 *
 * Each `onAction` closes over the level's own props, changes the world and then
 * moves the flow on itself — the engine never sees a duct. `isDone` covers the
 * other route: a direct click on the object changes the same world, and the poll
 * picks it up.
 *
 * The branching guards exist because both faults are reachable from the start: a
 * player who wanders into the attic and puts the branch right before taking a
 * single reading has nothing left to diagnose, so the flow skips ahead to
 * proving it instead of walking them through faults that are no longer there.
 */
export function createStateConfig(
  flex: FlexApi,
  pinch: PinchApi,
  inspect: InspectApi,
): StateConfig<GameState> {
  const isFixed = createIsFixed(flex, pinch)
  /** Any of the three attic stations counts as "up in the attic". */
  const inAttic = () => {
    const at = activeCameraPreset()
    return at === 'attic' || at === 'attic_closeup' || at === 'attic_plenum'
  }
  return {
    order: [
      'brief',
      'measure_ref',
      'goto_bedroom2',
      'measure_bedroom2',
      'goto_attic',
      'find_disconnect',
      'reconnect',
      'remeasure',
      'back_to_attic',
      'find_pinch',
      'free_pinch',
      'final_check',
      'complete',
    ],
    data: {
      brief: {
        hintKey: 'state.brief.hint',
        cameraPreset: 'bedroom1',
        btnKey: 'state.brief.btn',
      },
      measure_ref: {
        hintKey: 'state.measure_ref.hint',
        cameraPreset: 'bedroom1',
        measuring: true,
        btnKey: 'state.measure.btn',
        // The branch was put right before anything was measured → nothing left
        // to diagnose, so go straight to proving the room is served.
        onAction: (flow) => (isFixed() ? flow.jumpTo('final_check') : flow.advance()),
      },
      goto_bedroom2: {
        // No button: crossing the house is the step, by the camera strip or by
        // clicking the register itself.
        hintKey: 'state.goto_bedroom2.hint',
        isDone: () => activeCameraPreset() === 'bedroom2',
      },
      measure_bedroom2: {
        hintKey: 'state.measure_bedroom2.hint',
        cameraPreset: 'bedroom2',
        measuring: true,
        btnKey: 'state.measure.btn',
        // A healthy reading here means the branch is already right, and this
        // reading was itself the proof — there is nothing left to do.
        onAction: (flow) => (isFixed() ? flow.jumpTo('complete') : flow.advance()),
      },
      goto_attic: {
        hintKey: 'state.goto_attic.hint',
        // Any attic station counts, so a player who takes the strip straight to
        // a close-up is not left stranded on this step.
        isDone: inAttic,
      },
      find_disconnect: {
        // Deliberately no cameraPreset: we are already in the attic — that is
        // what the previous step required — and a preset flight here would drag
        // the player back out of any closer look they had just taken.
        hintKey: 'state.find_disconnect.hint',
        isDone: () =>
          inspect.isInspecting() ||
          activeCameraPreset() === 'attic_closeup' ||
          flex.isConnected(),
      },
      reconnect: {
        // No preset and no button, for the same reason the previous step has no
        // preset: the joint is only legible up close, and reaching for the duct
        // is the whole point of the step.
        hintKey: 'state.reconnect.hint',
        isDone: () => flex.isConnected(),
      },
      remeasure: {
        // The preset pulls back out of the attic and down into the room. This is
        // the reading that does the real teaching: 1.75, better than before and
        // still under the norm, so the job is not done.
        hintKey: 'state.remeasure.hint',
        cameraPreset: 'bedroom2',
        measuring: true,
        btnKey: 'state.measure.btn',
        onAction: (flow) => {
          // Pulled off again since — the room is starved for the old reason, so
          // stay put until it is seated.
          if (!flex.isConnected()) return
          // Both faults gone and just proven at the register: done.
          if (isFixed()) flow.jumpTo('complete')
          else flow.advance()
        },
      },
      back_to_attic: {
        hintKey: 'state.back_to_attic.hint',
        isDone: inAttic,
      },
      find_pinch: {
        // No cameraPreset again: the player is already up here, and the crush is
        // at the other end of the duct from the joint they just fixed, so the
        // step is getting themselves to that end and looking.
        //
        // Unlike find_disconnect this does not accept a closer look, because the
        // only station that offers one up here is the attic overview and that
        // frames the takeoff — the end already dealt with. Nothing anyone can
        // see from there is the crush, so seeing it has to mean the plenum.
        hintKey: 'state.find_pinch.hint',
        isDone: () => activeCameraPreset() === 'attic_plenum' || pinch.isFree(),
      },
      free_pinch: {
        hintKey: 'state.free_pinch.hint',
        isDone: () => pinch.isFree(),
      },
      final_check: {
        hintKey: 'state.final_check.hint',
        cameraPreset: 'bedroom2',
        measuring: true,
        btnKey: 'state.measure.btn',
        // Only finish on a branch that is actually right; anything undone since
        // leaves the reading short and the step waits.
        onAction: (flow) => {
          if (isFixed()) flow.advance()
        },
      },
      complete: {
        hintKey: 'state.complete.hint',
      },
    },
    airflow: AIRFLOW,
  }
}

/** Tools in the inventory drawer; dragging one onto its object applies it. */
export function createTools(hud: ReadingTaker): Tool[] {
  return [
    {
      id: 'anemometer',
      labelKey: 'tool.anemometer',
      iconNode: 'anemometer',
      // Either register is a valid place to hold the device, plus the device
      // itself once it is parked.
      targetNodes: ['supply_bedroom1', 'supply_bedroom2', 'anemometer'],
      usable: () => hud.canTakeReading(),
      apply: () => hud.takeReading(),
    },
  ]
}

/** Clickable objects: a click travels to them, then acts once already framed. */
export function createClickTargets(
  flex: FlexApi,
  pinch: PinchApi,
  hud: ReadingTaker,
): ClickTarget[] {
  return [
    { objectName: 'supply_bedroom1', preset: 'bedroom1' },
    { objectName: 'supply_bedroom2', preset: 'bedroom2' },
    // The device only exists while measuring, and the step already parks the
    // camera on it — so a click is always its own button, never a trip.
    {
      objectName: 'anemometer',
      preset: 'bedroom1',
      // The device travels between registers, so wherever it is standing is a
      // place a click means "read", never "travel".
      redundantFrom: ['bedroom2'],
      act: () => hud.takeReading(),
      canAct: () => hud.canTakeReading(),
    },
    // The duct is one target with two jobs, because it is one mesh: whichever
    // end of it is wrong is what a click works on. While it is off the takeoff
    // that is the only thing worth doing to it, and once it is seated the
    // remaining fault is the crush at the far end. The hint always names which
    // of the two the player is being asked for, so the click never has to be
    // guessed at.
    {
      objectName: 'flex_3',
      preset: 'attic',
      redundantFrom: ['attic_closeup', 'attic_plenum'],
      act: () => (flex.isConnected() ? pinch.toggle() : flex.toggle()),
    },
    // The takeoff plate is the same control as the duct's near end, and the
    // bigger target of the two — but it only exists while the duct is seated, so
    // in practice this is the "undo" and the duct itself is the fix.
    {
      objectName: 'cap_3',
      preset: 'attic_closeup',
      redundantFrom: ['attic'],
      act: () => flex.toggle(),
    },
    // The plenum is what is doing the crushing, so it works the crush loose too
    // — and unlike the duct it means only that, which makes it the unambiguous
    // target at the far end.
    {
      objectName: PLENUM,
      preset: 'attic_plenum',
      redundantFrom: ['attic'],
      act: () => pinch.toggle(),
    },
  ]
}
