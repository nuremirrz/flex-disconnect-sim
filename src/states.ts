import {
  activeCameraPreset,
  type AirflowConfig,
  type AirflowVisual,
  type ClickTarget,
  type HudProgressBase,
  type InspectApi,
  type ReadingTaker,
  type StateConfig,
  type StateData,
  type TaskConfig,
  type Tool,
} from '@hvac/engine'
import type { FlexApi } from './flex'
import type { PinchApi } from './pinch'
import type { ReadingsApi } from './readings'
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
export interface Register {
  node: string
  preset: string
  flow: () => number
}

/**
 * Whether the player is standing at a register — the one place the anemometer
 * has anything to read, and so the one condition on using it. See
 * deployDeviceAtRegisters() for why that is a station and not a step.
 */
export const createAtRegister =
  (registers: readonly Register[]) =>
  (): boolean =>
    registers.some((r) => r.preset === activeCameraPreset())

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
 * The four facts the checklist is keyed to, each read straight off the world.
 *
 * Gathered here rather than written out at the HUD's progress callback because
 * three things need the same answers and must not be able to disagree: the
 * checklist, the repaint watcher in main.ts that has to notice the moment one of
 * them flips, and isSolved() below.
 *
 * The readings recorder arrives as a getter because it cannot exist yet when
 * this is built — it needs the HUD, and the HUD needs this. Until it does,
 * nothing has been measured, which is exactly true.
 */
export interface LevelFacts {
  flexConnected: () => boolean
  pinchFreed: () => boolean
  bothMeasured: () => boolean
  bedroom2Healthy: () => boolean
}

export function createFacts(
  flex: FlexApi,
  pinch: PinchApi,
  readings: () => ReadingsApi | null,
): LevelFacts {
  return {
    flexConnected: () => flex.isConnected(),
    pinchFreed: () => pinch.isFree(),
    bothMeasured: () => {
      const taken = readings()
      return taken !== null && taken.takenAt('bedroom1') && taken.takenAt('bedroom2')
    },
    bedroom2Healthy: () => readings()?.healthyAt('bedroom2') ?? false,
  }
}

/** The four facts in the shape the HUD's checklist reads them. */
export const createProgress =
  (facts: LevelFacts) =>
  (base: HudProgressBase): TaskProgress => ({
    ...base,
    flexConnected: facts.flexConnected(),
    pinchFreed: facts.pinchFreed(),
    bothMeasured: facts.bothMeasured(),
    bedroom2Healthy: facts.bedroom2Healthy(),
  })

/**
 * Nothing left to do — one term per row of TASKS, so this is true exactly when
 * the checklist is full. See addSolvedEscape() for why that has to be asked.
 */
export const createIsSolved = (facts: LevelFacts) => (): boolean =>
  facts.bothMeasured() && facts.flexConnected() && facts.pinchFreed() && facts.bedroom2Healthy()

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
 *
 * None of it is a rail. Every fault is clickable from the first second, the
 * device works at either register whatever the flow is asking for, and the steps
 * below are a suggestion the player is free to run ahead of — see
 * deployDeviceAtRegisters() and addSolvedEscape().
 */
export interface FlowDeps {
  flex: FlexApi
  pinch: PinchApi
  inspect: InspectApi
  /** The registers, so the device knows where it can be used. */
  registers: readonly Register[]
  /** Every task actually done — see createIsSolved(). */
  isSolved: () => boolean
  /** The device's own "a reading is waiting to be taken" flag. */
  canTakeReading: () => boolean
  /** Whether a reading has been taken at a station, at any point. */
  measuredAt: (preset: string) => boolean
  /** Sends the camera to a station, as the strip does. */
  goToStation: (preset: string) => void
}

export function createStateConfig({
  flex,
  pinch,
  inspect,
  registers,
  isSolved,
  canTakeReading,
  measuredAt,
  goToStation,
}: FlowDeps): StateConfig<GameState> {
  const isFixed = createIsFixed(flex, pinch)
  const atRegister = createAtRegister(registers)
  /** The device's own button, offered only where the device can be used. */
  const measureBtn = () => (atRegister() ? 'state.measure.btn' : undefined)
  /**
   * A reading is on screen and has not been let go of yet: the device is out —
   * which now means the player is at a register, on any step — and it is no
   * longer offering to take one. Nothing should move the flow out from under a
   * number the player is still reading.
   */
  const holdingReading = () => atRegister() && !canTakeReading()
  /** Any of the three attic stations counts as "up in the attic". */
  const inAttic = () => {
    const at = activeCameraPreset()
    return at === 'attic' || at === 'attic_closeup' || at === 'attic_plenum'
  }
  const order: GameState[] = [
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
  ]
  return {
    order,
    data: openUpFlow(order, { atRegister, isSolved, holdingReading }, {
      brief: {
        hintKey: 'state.brief.hint',
        cameraPreset: 'bedroom1',
        // The device is in the player's hands here as anywhere else, and the
        // engine gives a deployed device the button before the step gets it. So
        // the button says what it will actually do: take the reading where there
        // is one to take, and otherwise start the job — which is what it means
        // for a player who has wandered off somewhere there is nothing to read.
        get btnKey() {
          return measureBtn() ?? 'state.brief.btn'
        },
      },
      measure_ref: {
        hintKey: 'state.measure_ref.hint',
        cameraPreset: 'bedroom1',
        get btnKey() {
          return measureBtn()
        },
        // The reference reading already exists — taken during the briefing by a
        // player who reached for the device before being asked. Nothing here to
        // ask for twice, so long as it is not the one still on screen.
        isDone: () => measuredAt('bedroom1') && !holdingReading(),
        // The branch was put right before anything was measured → nothing left
        // to diagnose, so go straight to proving the room is served.
        onAction: (flow) => (isFixed() ? flow.jumpTo('final_check') : flow.advance()),
      },
      goto_bedroom2: {
        // No button of its own: crossing the house is the step, by the camera
        // strip or by clicking the register itself. The one below only shows up
        // while a reading taken off the path is in hand, and takes the player
        // where the step is asking them to go.
        hintKey: 'state.goto_bedroom2.hint',
        isDone: () => activeCameraPreset() === 'bedroom2',
        onAction: () => goToStation('bedroom2'),
      },
      measure_bedroom2: {
        hintKey: 'state.measure_bedroom2.hint',
        cameraPreset: 'bedroom2',
        get btnKey() {
          return measureBtn()
        },
        // A healthy reading here means the branch is already right, and this
        // reading was itself the proof — there is nothing left to do.
        onAction: (flow) => (isFixed() ? flow.jumpTo('complete') : flow.advance()),
      },
      goto_attic: {
        hintKey: 'state.goto_attic.hint',
        // Any attic station counts, so a player who takes the strip straight to
        // a close-up is not left stranded on this step.
        isDone: inAttic,
        onAction: () => goToStation('attic'),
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
        onAction: () => goToStation('attic_closeup'),
      },
      reconnect: {
        // No preset and no button, for the same reason the previous step has no
        // preset: the joint is only legible up close, and reaching for the duct
        // is the whole point of the step.
        hintKey: 'state.reconnect.hint',
        isDone: () => flex.isConnected(),
        onAction: () => goToStation('attic_closeup'),
      },
      remeasure: {
        // The preset pulls back out of the attic and down into the room. This is
        // the reading that does the real teaching: 1.75, better than before and
        // still under the norm, so the job is not done.
        hintKey: 'state.remeasure.hint',
        cameraPreset: 'bedroom2',
        get btnKey() {
          return measureBtn()
        },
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
        onAction: () => goToStation('attic'),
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
        onAction: () => goToStation('attic_plenum'),
      },
      free_pinch: {
        hintKey: 'state.free_pinch.hint',
        isDone: () => pinch.isFree(),
        onAction: () => goToStation('attic_plenum'),
      },
      final_check: {
        hintKey: 'state.final_check.hint',
        cameraPreset: 'bedroom2',
        get btnKey() {
          return measureBtn()
        },
        // Only finish on a branch that is actually right; anything undone since
        // leaves the reading short and the step waits.
        onAction: (flow) => {
          if (isFixed()) flow.advance()
        },
      },
      complete: {
        hintKey: 'state.complete.hint',
      },
    }),
    airflow: AIRFLOW,
  }
}

/**
 * Opens the flow up, so the steps below are a guide rather than a rail.
 *
 * Two things are added to every step short of the last one, in one pass because
 * both are the same idea — what the player may do is decided by the world they
 * are standing in, not by the step the flow has reached:
 *
 *  1. the device is out wherever they are standing at a register, so a reading
 *     can be taken at any time, on any step (deployDeviceAtRegisters);
 *  2. the level ends as soon as everything is actually done, wherever the flow
 *     had got to (addSolvedEscape).
 *
 * The steps are mutated in place rather than copied because `measuring` is a
 * getter — spreading a step would freeze it at whatever it read at build time.
 * They are built one call up and handed straight out, so nothing else can be
 * holding the originals.
 */
function openUpFlow(
  order: readonly GameState[],
  deps: { atRegister: () => boolean; isSolved: () => boolean; holdingReading: () => boolean },
  data: Record<GameState, StateData<GameState>>,
): Record<GameState, StateData<GameState>> {
  // The last step is the level being over: no device out, nothing to escape to.
  for (const state of order.slice(0, -1)) {
    deployDeviceAtRegisters(data[state], deps.atRegister)
    addSolvedEscape(data[state], deps.isSolved, deps.holdingReading)
  }
  return data
}

/**
 * Puts the anemometer in the player's hands at either register, whatever the
 * flow is currently asking for.
 *
 * The engine takes `measuring` as a property of the step — the flow says when
 * the device comes out, and away from those steps it cannot be used at all. That
 * is a rail: it makes measuring something the level grants rather than something
 * the player does, and it means a player who goes and puts the branch right off
 * their own bat cannot then go and check their own work.
 *
 * A register is where the device has something to read — see DEVICE_POSES, which
 * is where it parks at each station — so being at one is the honest condition,
 * and it is a station, not a step. Handing the engine a getter rather than a
 * boolean is what makes that a live answer instead of one frozen at build time.
 *
 * The measuring steps keep their own button through measureBtn(), which asks the
 * same question — so the button is offered where the device is, and nowhere else
 * (a "Measure" button up in the attic would advance the step without measuring
 * anything).
 */
function deployDeviceAtRegisters(step: StateData<GameState>, atRegister: () => boolean): void {
  Object.defineProperty(step, 'measuring', { get: atRegister, enumerable: true })
}

/**
 * Lets a finished level finish, from whatever step the flow is standing on.
 *
 * The checklist is keyed to what the player has actually done and the flow is a
 * fixed order of steps, so the two can legitimately disagree — that is the point
 * of keeping them apart. But it means every row can tick while the flow still
 * has steps in hand: park on one that waits for a camera move or a button press,
 * do the remaining work from where you are, and the level is over on screen with
 * nothing saying so. The result card is shown by the engine on *entering* the
 * last step, so until the flow gets there it never appears — and what moved it
 * along, for the player who hit this, was wandering between camera stations
 * until the parked step's goal happened to be met.
 *
 * So every step short of the last one gains "…or there is nothing left to do".
 * The engine's poll advances one step per frame, so the flow walks itself to the
 * end within a few frames of the last task ticking, wherever it had got to.
 *
 * Note this cannot fire early: isSolved() includes a healthy reading at bedroom
 * 2, which only exists if the player took it — the proof the level is built
 * around has happened by definition.
 *
 * ── Except while that reading is still on screen ─────────────────────────────
 * Which is the one thing the escape must not cut short. The number is the point
 * of the level, and on a measuring step it stays up until the player presses
 * Continue — so finishing the moment it lands would whip it off the panel, and
 * the device with it, before it had been read. On those steps the button is
 * already the way on and says so, so the escape holds back and lets it be
 * pressed. It is only if the player walks away instead — the camera leaves and
 * the reading is dropped — that there is nothing to wait for and the level ends
 * itself.
 */
function addSolvedEscape(
  step: StateData<GameState>,
  isSolved: () => boolean,
  holdingReading: () => boolean,
): void {
  const goal = step.isDone
  step.isDone = () => (isSolved() && !holdingReading()) || goal?.() === true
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
    // A register is a trip from anywhere else and a reading once you are there,
    // so the grille is its own "measure here" button — the same action as the
    // device's button and as dragging the anemometer out of the drawer, and
    // available for the same reason: standing at a register is all it takes.
    {
      objectName: 'supply_bedroom1',
      preset: 'bedroom1',
      act: () => hud.takeReading(),
      canAct: () => hud.canTakeReading(),
    },
    {
      objectName: 'supply_bedroom2',
      preset: 'bedroom2',
      act: () => hud.takeReading(),
      canAct: () => hud.canTakeReading(),
    },
    // The device is only out where it can be used, and it is standing at the
    // register the camera is at — so a click on it is always its own button,
    // never a trip.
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
