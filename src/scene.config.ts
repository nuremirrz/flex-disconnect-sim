import { activeCameraPreset, type CameraPreset, type LabelConfig } from '@hvac/engine'

/** The GLB this level is built on — a different house from the first three. */
export const MODEL = 'House.glb'

/**
 * Fixed inspection viewpoints, named for the place each one frames. The first is
 * where the camera starts, so the level opens in bedroom 1 — the reference room.
 *
 * The ceiling plane both registers sit in is y = 2.840; the attic runs from
 * y ≈ 3.24 (its floor, where the takeoff plates are) up to the roof.
 */
export const CAMERAS: CameraPreset[] = [
  {
    // Bedroom 1 — the healthy reference. Aimed at where the anemometer parks
    // rather than at the register, so the device and its screen are the subject
    // and the grille frames it from above. The approach is from −z because that
    // is the side the device's screen faces; from the other side the reading is
    // hidden behind the case.
    name: 'bedroom1',
    position: { x: 7.01, y: 2.29, z: -0.34 },
    target: { x: 6.829, y: 2.72, z: 0.709 },
  },
  {
    // Bedroom 2 — the same shot, mirrored across the house to x ≈ 0.17, so the
    // two rooms compare with nothing but the airflow different between them.
    name: 'bedroom2',
    position: { x: 0.356, y: 2.29, z: -0.336 },
    target: { x: 0.175, y: 2.72, z: 0.713 },
  },
  {
    // The attic, wide enough to hold the whole branch at once: the plenum it
    // leaves on the right, the loose mouth in the middle, and the takeoff it
    // should be sitting on below that. From +z, across the duct rather than
    // along it — the leak sprays roughly −x, so this carries the plume across
    // the frame instead of straight into the lens.
    name: 'attic',
    position: { x: 1.55, y: 4.3, z: 3.1 },
    target: { x: 0.3, y: 3.45, z: 0.9 },
  },
  {
    // The joint itself, close enough to read: the duct's mouth, the open takeoff
    // under it — with the bedroom's grille visible straight through the hole —
    // and the air pouring past both.
    name: 'attic_closeup',
    position: { x: 0.94, y: 3.93, z: 1.91 },
    target: { x: 0.07, y: 3.35, z: 0.78 },
  },
  {
    // The other end of the same duct: where it leaves the plenum. This is the
    // second fault's station — the flattened section is only legible from close
    // in, and it is a metre and a half from the takeoff, so it needs its own
    // viewpoint rather than sharing the one above.
    //
    // Nearly level with the duct on purpose. The crush closes it vertically, so
    // from overhead the squashed stretch reads as no more than a change in
    // width; from the side it is unmistakable. Aimed at the crushed stretch
    // itself — world x ≈ 0.82…1.11 — rather than at the box.
    name: 'attic_plenum',
    position: { x: 0.99, y: 3.85, z: 2.54 },
    target: { x: 0.97, y: 3.56, z: 1.22 },
  },
]

/**
 * Stations that offer a "look closer" view. These are camera preset names, not
 * object names — the engine's inspect view works off the active station's pose.
 * `attic_closeup` is left out: it is already the close look.
 */
export const INSPECTABLE = ['bedroom1', 'bedroom2', 'attic']

// ── Geometry of the joint, read off the GLB ──────────────────────────────────
//
// flex_3 is a 0.30 m duct whose centreline runs in seven rings from its mouth to
// the plenum it is buried in:
//
//   mouth   (0.069, 3.239, 0.714)  ← seats on cap_3, whose top face is y 3.243
//           (0.240, 3.328, 0.749)
//           …rising and curving toward +x/+z…
//   plenum  (1.442, 3.549, 1.500)  ← buried in Box001, never moves
//
// and cap_3 sits directly above supply_bedroom2 (0.173, 2.844, 0.718). So the
// branch is Box001 → flex_3 → cap_3 → supply_bedroom2, and it is the only path
// air has into bedroom 2.

/** Where the duct is buried in the plenum — the end that stays put. */
export const FLEX_PIVOT = { x: 1.442, y: 3.549, z: 1.5 }

/** Where its mouth sits when seated on the takeoff. */
export const FLEX_MOUTH = { x: 0.069, y: 3.239, z: 0.714 }

/** Radius of the duct's mouth, for sizing the leak that pours out of it. */
export const FLEX_MOUTH_RADIUS = 0.095

/**
 * The attic deck, in world Y — the top face of the takeoff plates, which is the
 * surface everything up here stands on. The leak spreads along it: the loose
 * mouth hangs only ~0.2 m above the boards, so air pouring out has nowhere to
 * fall to and runs out across them instead.
 */
export const ATTIC_DECK_Y = 3.25

/**
 * How the duct hangs once it is off the takeoff, as rotations about FLEX_PIVOT.
 *
 * A disconnected flex stays buried in the plenum and only its free end comes
 * away, so the whole duct swings about that buried end rather than about the
 * joint. Both angles are small — the duct is 1.6 m long, so a little rotation
 * moves the mouth a lot:
 *
 *   tiltZ −0.16 rad lifts the mouth ≈0.22 m clear of the plate. Lifting rather
 *     than dropping is deliberate: a drop would push the mouth through the
 *     attic floor and out of the bedroom ceiling below.
 *   swingY +0.10 rad carries it ≈0.14 m sideways, so it hangs beside the
 *     takeoff instead of hovering directly over it, which reads as "off" at a
 *     glance rather than "floating".
 */
export const FLEX_BROKEN = { tiltZ: -0.16, swingY: 0.1 }

/** How long the duct takes to swing back onto the takeoff, in seconds. */
export const FLEX_RESEAT_SECONDS = 1.1

// ── The second fault: the duct crushed where it leaves the plenum ────────────
//
// The plenum has settled onto its own collar and flattened the duct against it,
// so the branch is strangled at the point it starts. Nothing in the model moves
// for this — the crush is a deformation of the last stretch of flex_3 itself,
// which is why it is described here in the duct's own geometry space rather
// than in world coordinates.
//
// The mesh sits under a node whose origin is world (0.814, 3.355, 1.263) with no
// rotation or scale, so a geometry-space point is simply the authored world
// point minus that origin. The last three centreline rings:
//
//   world (0.822, 3.553, 1.132) → local (0.008, 0.198, -0.131)
//   world (1.107, 3.562, 1.302) → local (0.293, 0.207,  0.039)
//   world (1.442, 3.549, 1.500) → local (0.628, 0.194,  0.237)  ← inside the box
//
// The crush takes the first two. The third is the ring that disappears into the
// plenum, so crushing it would put the worst of the damage where nobody can see
// it. Working in geometry space also means the crush is unaffected by the pivot
// the duct swings on — the two faults can be present, and fixed, in either order
// without interfering.

/** The crushed stretch, in the duct mesh's own geometry space. */
export const PINCH_SEGMENT = {
  from: { x: 0.008, y: 0.198, z: -0.131 },
  to: { x: 0.293, y: 0.207, z: 0.039 },
}

/**
 * How hard the crush bites, across the duct's section.
 *
 * `flatten` is what is left of the duct's height where the crush is worst, and
 * `widen` is how far it spreads sideways to make up for it — a squashed flex
 * goes oval, it does not lose volume. `falloff` is how far along the duct the
 * crush reaches from the middle of PINCH_SEGMENT, in metres; the centreline
 * rings are 0.33 m apart, so this has to cover the two either side of it
 * without touching the third.
 */
export const PINCH_SHAPE = { flatten: 0.28, widen: 1.3, falloff: 0.42 }

/** The plenum both branches leave — and, at its collar, what is doing the
 *  crushing. Named here because the level reaches for it as a click target. */
export const PLENUM = 'Box001'

/** How long the duct takes to spring back to round once it is freed, in seconds. */
export const PINCH_RELEASE_SECONDS = 0.9

/**
 * Pushing the duct's open end on into the plenum, in the same geometry space.
 *
 * The model leaves the branch stopping dead on the plenum's face: the tube is
 * open-ended and its final ring sits exactly in the plane of the box, so at any
 * grazing angle you see a sliver of the duct's inside and daylight between the
 * two. `from`/`to` are the last two centreline rings, which give the direction
 * the duct is running when it arrives; `depth` is how far along that the end is
 * carried, and `reach` how far back the push fades to nothing, so only the final
 * ring moves and the duct simply ends up longer.
 *
 * 0.12 m clears the face with room to spare — the box runs on to x 2.191 — and
 * puts the open mouth where a duct pulled over a collar actually ends up. This
 * is a fix for how the model was built, so every shape of the duct gets it.
 */
export const PLENUM_SEAT = {
  from: { x: 0.293, y: 0.207, z: 0.039 },
  to: { x: 0.628, y: 0.194, z: 0.237 },
  depth: 0.12,
  reach: 0.3,
}

/**
 * Where the anemometer parks at each station, in world space. Both registers are
 * the same part mirrored across the house, so the device hangs at the centre of
 * whichever one is being measured, 0.144 m below the ceiling plane — the same
 * offset the model itself parked it at, over bedroom 1.
 */
const DEVICE_POSES: Record<string, { x: number; y: number; z: number }> = {
  bedroom1: { x: 6.829, y: 2.697, z: 0.709 },
  bedroom2: { x: 0.175, y: 2.696, z: 0.713 },
}

/** Carries the device to the register the camera is at. */
export function createDevicePose(): () => { x: number; y: number; z: number } | null {
  return () => DEVICE_POSES[activeCameraPreset() ?? ''] ?? null
}

// GLB object each label rides on, its i18n key, and the steps it lights up on.
export const LABELS: LabelConfig[] = [
  {
    objectName: 'supply_bedroom1',
    labelKey: 'label.bedroom1',
    activeOnStates: ['brief', 'measure_ref'],
  },
  {
    objectName: 'supply_bedroom2',
    labelKey: 'label.bedroom2',
    activeOnStates: ['goto_bedroom2', 'measure_bedroom2', 'remeasure'],
  },
  {
    objectName: 'flex_3',
    labelKey: 'label.flex',
    activeOnStates: ['goto_attic', 'find_disconnect', 'reconnect'],
    // The duct is a metre and a half of tube; the default 0.6 m lift would put
    // its tag inside the roof.
    yOffset: 0.35,
  },
  {
    // The second fault is at the far end of the same duct, so the tag moves to
    // the plenum: that is what the player is being sent to look at, and tagging
    // the duct again would point at the end they have already dealt with.
    objectName: PLENUM,
    labelKey: 'label.plenum',
    activeOnStates: ['back_to_attic', 'find_pinch', 'free_pinch'],
    yOffset: 0.3,
  },
]
