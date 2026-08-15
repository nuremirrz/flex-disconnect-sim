import {
  activeCameraPreset,
  applyStartCamera,
  createAirflowVisuals,
  createBreadcrumbs,
  createCameraStrip,
  createHints,
  createHud,
  createInspect,
  createInteractions,
  createInventory,
  createResultOverlay,
  createScene,
  flyToCameraPresetByName,
  getInitialLang,
  getLang,
  initCameraMotion,
  initLocaleBridge,
  loadModel,
  onChange,
  registerDictionary,
  setLang,
  t,
  type HintsApi,
} from '@hvac/engine'
import { createFlex } from './flex'
import { createPinch } from './pinch'
import { createLeak } from './leak'
import { createReadings, type ReadingsApi } from './readings'
import { dict } from './content'
import { CAMERAS, INSPECTABLE, LABELS, MODEL, createDevicePose } from './scene.config'
import {
  TASKS,
  createAirflowConfig,
  createClickTargets,
  createFacts,
  createIsSolved,
  createLeakFlow,
  createProgress,
  createReading,
  createRegisters,
  createStateConfig,
  createTools,
  inNorm,
  type GameState,
  type TaskProgress,
} from './states'

const container = document.getElementById('app')
if (!container) {
  throw new Error('Missing #app container in index.html')
}

// Dictionary first of all: the engine ships no strings, and registering does not
// re-render what is already on screen — so nothing may call t() before this.
registerDictionary(dict)

// Locale next, before anything renders: ?lang=… sets the initial locale, and a
// trusted embedding parent can switch it live over postMessage.
setLang(getInitialLang())
initLocaleBridge()

// Keep the tab title and <html lang> in sync with the active locale.
const applyDocumentMeta = () => {
  document.title = t('ui.docTitle')
  document.documentElement.lang = getLang()
}
applyDocumentMeta()
onChange(applyDocumentMeta)

// Boot the scene, start on bedroom 1 (before the first frame), mount the
// gameplay HUD, then load the model.
const ctx = createScene(container, {
  cameras: CAMERAS,
  inspectable: INSPECTABLE,
  model: MODEL,
})
initCameraMotion(ctx)
applyStartCamera(ctx)
// Bottom-left camera strip: thumbnail per preset (stills captured after load).
const cameraStrip = createCameraStrip(ctx)
// "Look closer" inspect view + top-center breadcrumbs that reflect the location.
const inspect = createInspect(ctx)
createBreadcrumbs(ctx, inspect)
// The branch's two faults, one prop each: the duct off its takeoff, and the
// duct crushed where it leaves the plenum. Both are just a world change and a
// boolean back, and both are clickable from the start.
const flex = createFlex(ctx)
const pinch = createPinch(ctx)
// The flow's isDone closes over the props and the closer-look view, so it is
// built after all three.
// How much air each register passes; the device and the visible streams share it.
const registers = createRegisters(flex, pinch)
// The checklist reads per-station measurement history, which needs the HUD to
// exist first — and the HUD paints (and so asks for progress) the moment it is
// built. So the recorder is filled in further down, and until it is, nothing has
// been measured, which is exactly true.
let readings: ReadingsApi | null = null
// The four things the level tracks, in one place: the checklist reads them, the
// flow asks them whether there is anything left to do, and the watcher at the
// bottom of this file repaints when one of them changes.
const facts = createFacts(flex, pinch, () => readings)
const isSolved = createIsSolved(facts)
// The device's own "a reading is waiting to be taken" flag, which the flow needs
// so it does not end the level over the top of a reading the player is still
// looking at. It arrives in a box for the same reason the recorder does: it
// belongs to the HUD, and the HUD is built from the flow this makes. Until then
// there is nothing on screen to read.
let canTakeReading: (() => boolean) | null = null
const states = createStateConfig({
  flex,
  pinch,
  inspect,
  registers,
  isSolved,
  canTakeReading: () => canTakeReading?.() ?? true,
  measuredAt: (preset) => readings?.takenAt(preset) ?? false,
  // What the camera strip does, offered as a button: the way back onto the
  // guided path for a player who has wandered off it.
  goToStation: (preset) => flyToCameraPresetByName(ctx, preset),
})
// 3D labels + active-object highlight, driven by the HUD's state changes.
const hints = createHints(ctx, LABELS)
// The HUD pushes every step it enters into the hints. Tapping that on the way
// through is how the level learns which step is current — it needs to know
// whether the flow is on a measuring one — without the engine having to hand out
// its state machine.
let step: GameState = states.order[0]
const trackedHints: HintsApi = {
  update: (state) => {
    step = state as GameState
    hints.update(state)
  },
}
// Level-complete result card (shown on the final state; Restart reloads).
const overlay = createResultOverlay()
const reading = createReading(registers)
const hud = createHud<GameState, TaskProgress>(ctx, {
  states,
  tasks: TASKS,
  reading,
  devicePose: createDevicePose(),
  progress: createProgress(facts),
  slug: 'flex-disconnect-sim',
  hints: trackedHints,
  overlay,
})
canTakeReading = hud.canTakeReading
readings = createReadings(ctx, hud, reading, inNorm, () => states.data[step].measuring === true)
// Repaint whenever anything the level owns changes under the HUD.
//
// The HUD repaints on its own events — the step changing, the reading changing,
// a camera flight while a reading is in hand — and none of those covers what
// this level puts on that panel. A reading is recorded on the frame after it is
// taken and a prop only counts as repaired once its animation has run out, so a
// row the player's last action just earned would sit unticked; and the device
// now comes out by station rather than by step, so simply walking to a register
// changes what the panel and the button should say. Both are answered here: what
// the level knows, watched for change, repainted when it moves.
let painted = ''
ctx.onFrame(() => {
  const now = [
    activeCameraPreset(),
    facts.bothMeasured(),
    facts.flexConnected(),
    facts.pinchFreed(),
    facts.bedroom2Healthy(),
  ].join()
  if (now === painted) return
  painted = now
  hud.syncModel() // the HUD's own "repaint from current state"
})
// Visible airflow out of both registers, so the starved one reads as weak.
createAirflowVisuals(ctx, createAirflowConfig(registers))
// …and the air the loose branch is losing into the attic instead.
createLeak(ctx, flex, createLeakFlow(registers, flex))
createInteractions(ctx, { clickTargets: createClickTargets(flex, pinch, hud) })
// Bottom-right inventory drawer: drag the anemometer onto either register.
const inventory = createInventory(ctx, { tools: createTools(hud) })
loadModel(ctx, () => {
  hud.syncModel()
  cameraStrip.capture() // snapshot each preset now the model is in the scene
  inventory.syncModel() // render tool icons from the model
  if (import.meta.env.DEV) {
    reportMissingNodes()
    // Console handles for tuning camera presets and checking prop state against
    // the running scene. Stripped from production builds.
    Object.assign(window as unknown as Record<string, unknown>, {
      sim: { ctx, flex, pinch, readings, hud },
    })
  }
})

/**
 * Names every node the level reaches for by name, and says whether the model
 * actually has it. A typo or a renamed node in the GLB otherwise fails silently
 * — the label just never appears, the click target never resolves — so this
 * turns that into one line in the console. Dev builds only.
 */
function reportMissingNodes(): void {
  const wanted = [
    ...LABELS.map((l) => l.objectName),
    ...createClickTargets(flex, pinch, hud).map((c) => c.objectName),
    ...createTools(hud).flatMap((tool) => [tool.iconNode, ...tool.targetNodes]),
    'impeller', // the anemometer's spinning part, resolved inside the engine
    'cap_3', // hidden at start, so confirm it exists before anything hides it
  ]
  const found: string[] = []
  const missing: string[] = []
  for (const name of [...new Set(wanted)]) {
    ;(ctx.scene.getObjectByName(name) ? found : missing).push(name)
  }
  console.info(`[${MODEL}] resolved ${found.length}/${found.length + missing.length}:`, found)
  if (missing.length) console.error(`[${MODEL}] MISSING nodes:`, missing)
}
