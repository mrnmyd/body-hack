/**
 * Exercise library, transcribed from docs/training-plan.md (the plan wins over intake.md).
 * When the plan doc changes, update this file to match.
 */

export type Muscle =
  | 'chest'
  | 'upper-chest'
  | 'front-delts'
  | 'side-delts'
  | 'rear-delts'
  | 'rotator-cuff'
  | 'triceps'
  | 'biceps'
  | 'lats'
  | 'upper-back'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'core'

/** How the logged number is read. `assist`: kg of machine assistance, lower is better. */
export type LoadType = 'weight' | 'assist'

export type Injury = 'shoulder' | 'back'

export type Swap = {
  /** An ExerciseId; kept as string to avoid a circular type. exercises.test.ts checks every target exists. */
  to: string
  /** Overrides the session's prescription when the swap brings its own (e.g. 3 × 12–15). */
  prescription?: { sets?: number; repMin: number; repMax: number }
}

export type Exercise = {
  id: string
  name: string
  muscles: { primary: Muscle[]; secondary?: Muscle[] }
  cues?: string[]
  loadType?: LoadType
  /** Weight added (or assistance removed) when double progression is due. */
  incrementKg: number
  /** Hard cap from the injury rules; prefills and progression never go above it. */
  maxLoadKg?: number
  /** Reps are per arm / per side. */
  perSide?: boolean
  /** Rotator-cuff rehab work; counts towards the rehab quest and is never optional. */
  rehab?: boolean
  /** Asks the matching pain check during the session. */
  sensitive?: Injury
  /** In order: the first is tried first, then the next if that hurts too. */
  swaps?: Swap[]
}

const UPPER = 2.5
const LEGS = 5

export const EXERCISES = {
  // Push
  'bench-press': {
    id: 'bench-press',
    name: 'Flat barbell bench press',
    muscles: { primary: ['chest'], secondary: ['triceps', 'front-delts'] },
    cues: ['1 s pause on the chest', 'Elbows ~45° from the torso'],
    incrementKg: UPPER,
    sensitive: 'shoulder',
    swaps: [{ to: 'db-press-neutral' }, { to: 'machine-chest-press' }],
  },
  'db-press-neutral': {
    id: 'db-press-neutral',
    name: 'Flat neutral-grip DB press',
    muscles: { primary: ['chest'], secondary: ['triceps', 'front-delts'] },
    cues: ['Palms facing each other', 'Controlled depth, stop short of pain'],
    incrementKg: UPPER,
    sensitive: 'shoulder',
  },
  'incline-machine-press': {
    id: 'incline-machine-press',
    name: 'Incline machine chest press',
    muscles: { primary: ['upper-chest'], secondary: ['triceps', 'front-delts'] },
    cues: ['Adjustable bench at its lowest incline', 'Stop short of the painful range'],
    incrementKg: UPPER,
    sensitive: 'shoulder',
  },
  'machine-chest-press': {
    id: 'machine-chest-press',
    name: 'Seated machine chest press',
    muscles: { primary: ['chest'], secondary: ['triceps', 'front-delts'] },
    cues: ['Elbows ~45° from the torso'],
    incrementKg: UPPER,
    sensitive: 'shoulder',
  },
  'smith-incline-press': {
    id: 'smith-incline-press',
    name: 'Smith machine low-incline press',
    muscles: { primary: ['upper-chest'], secondary: ['triceps', 'front-delts'] },
    cues: ['Bench at 15–20°', 'The bar alone is 30–40 kg: start with just the bar'],
    incrementKg: UPPER,
    sensitive: 'shoulder',
    swaps: [{ to: 'incline-machine-press' }],
  },
  'pec-deck': {
    id: 'pec-deck',
    name: 'Pec deck',
    muscles: { primary: ['chest'] },
    cues: ['1 s squeeze', "Don't let the arms travel behind the body"],
    incrementKg: UPPER,
  },
  'low-high-cable-fly': {
    id: 'low-high-cable-fly',
    name: 'Low-to-high cable fly',
    muscles: { primary: ['upper-chest'] },
    cues: ['Finish at upper-chest height'],
    incrementKg: UPPER,
  },
  'cable-lateral-raise': {
    id: 'cable-lateral-raise',
    name: 'Cable lateral raise',
    muscles: { primary: ['side-delts'] },
    cues: ['Arms slightly forward (scapular plane)', 'Stop just below the painful height'],
    incrementKg: UPPER,
    sensitive: 'shoulder',
  },
  'rope-pushdown': {
    id: 'rope-pushdown',
    name: 'Rope triceps pushdown',
    muscles: { primary: ['triceps'] },
    incrementKg: UPPER,
  },
  'v-bar-pushdown': {
    id: 'v-bar-pushdown',
    name: 'V-bar triceps pushdown',
    muscles: { primary: ['triceps'] },
    incrementKg: UPPER,
  },
  'cross-body-triceps-ext': {
    id: 'cross-body-triceps-ext',
    name: 'Single-arm cross-body cable triceps extension',
    muscles: { primary: ['triceps'] },
    incrementKg: UPPER,
    perSide: true,
  },

  // Rehab and rear delts
  'face-pull': {
    id: 'face-pull',
    name: 'Face pull (rope)',
    muscles: { primary: ['rear-delts', 'rotator-cuff'] },
    cues: ['Light and pain-free'],
    incrementKg: UPPER,
    rehab: true,
  },
  'side-lying-er': {
    id: 'side-lying-er',
    name: 'Side-lying DB external rotation',
    muscles: { primary: ['rotator-cuff'] },
    cues: ['Light', 'Elbow pinned to the side'],
    incrementKg: 1,
    perSide: true,
    rehab: true,
  },
  'cable-er': {
    id: 'cable-er',
    name: 'Cable external rotation',
    muscles: { primary: ['rotator-cuff'] },
    cues: ['Light', 'Elbow pinned to the side'],
    incrementKg: 1,
    perSide: true,
    rehab: true,
  },
  'reverse-pec-deck': {
    id: 'reverse-pec-deck',
    name: 'Reverse pec deck',
    muscles: { primary: ['rear-delts'], secondary: ['upper-back'] },
    incrementKg: UPPER,
  },

  // Pull
  'chest-supported-row': {
    id: 'chest-supported-row',
    name: 'Chest-supported row machine or T-bar row',
    muscles: { primary: ['upper-back', 'lats'], secondary: ['biceps', 'rear-delts'] },
    cues: ['Chest stays on the pad'],
    incrementKg: UPPER,
  },
  'lat-pulldown': {
    id: 'lat-pulldown',
    name: 'Lat pulldown',
    muscles: { primary: ['lats'], secondary: ['biceps'] },
    cues: ['Shoulder-width or neutral grip'],
    incrementKg: UPPER,
  },
  'seated-cable-row': {
    id: 'seated-cable-row',
    name: 'Seated cable row, V-grip',
    muscles: { primary: ['upper-back', 'lats'], secondary: ['biceps'] },
    cues: ['Torso still, no rocking'],
    incrementKg: UPPER,
  },
  'pull-up': {
    id: 'pull-up',
    name: 'Pull-ups',
    muscles: { primary: ['lats'], secondary: ['biceps', 'upper-back'] },
    cues: ['Assisted machine if needed', 'Drop the assistance as your weight falls'],
    loadType: 'assist',
    incrementKg: 5,
  },
  'single-arm-machine-row': {
    id: 'single-arm-machine-row',
    name: 'Single-arm machine row',
    muscles: { primary: ['lats', 'upper-back'], secondary: ['biceps'] },
    incrementKg: UPPER,
    perSide: true,
  },
  'close-grip-pulldown': {
    id: 'close-grip-pulldown',
    name: 'Close-grip neutral lat pulldown',
    muscles: { primary: ['lats'], secondary: ['biceps'] },
    incrementKg: UPPER,
  },
  'straight-arm-pulldown': {
    id: 'straight-arm-pulldown',
    name: 'Straight-arm cable pulldown',
    muscles: { primary: ['lats'] },
    incrementKg: UPPER,
  },
  'preacher-curl': {
    id: 'preacher-curl',
    name: 'Preacher curl',
    muscles: { primary: ['biceps'] },
    cues: ['EZ bar or machine'],
    incrementKg: UPPER,
  },
  'hammer-curl': {
    id: 'hammer-curl',
    name: 'Hammer curl',
    muscles: { primary: ['biceps'] },
    incrementKg: UPPER,
  },
  'ez-bar-curl': {
    id: 'ez-bar-curl',
    name: 'EZ-bar curl',
    muscles: { primary: ['biceps'] },
    incrementKg: UPPER,
  },
  'bayesian-curl': {
    id: 'bayesian-curl',
    name: 'Bayesian cable curl',
    muscles: { primary: ['biceps'] },
    cues: ['Cable behind you'],
    incrementKg: UPPER,
    perSide: true,
  },

  // Legs
  'pendulum-squat': {
    id: 'pendulum-squat',
    name: 'Pendulum squat',
    muscles: { primary: ['quads'], secondary: ['glutes'] },
    cues: ['As deep as possible while the lower back stays on the pad'],
    incrementKg: LEGS,
    sensitive: 'back',
    swaps: [{ to: 'lever-squat' }],
  },
  'lever-squat': {
    id: 'lever-squat',
    name: 'Lever squat machine',
    muscles: { primary: ['quads'], secondary: ['glutes'] },
    cues: ['Occasional swap only', 'Moderate weight, and only if pain-free'],
    incrementKg: LEGS,
    sensitive: 'back',
  },
  'leg-press-quad': {
    id: 'leg-press-quad',
    name: 'Leg press (quad focus)',
    muscles: { primary: ['quads'], secondary: ['glutes'] },
    cues: ['Feet mid-to-low, shoulder width', 'Stop before the pelvis tucks or the lower back lifts'],
    incrementKg: LEGS,
    sensitive: 'back',
  },
  'leg-press-glute': {
    id: 'leg-press-glute',
    name: 'Leg press (glute focus)',
    muscles: { primary: ['glutes'], secondary: ['quads', 'hamstrings'] },
    cues: ['Feet high and wide', 'Stop before the lower back lifts off the pad'],
    incrementKg: LEGS,
    sensitive: 'back',
  },
  'leg-extension': {
    id: 'leg-extension',
    name: 'Leg extension',
    muscles: { primary: ['quads'] },
    cues: ['1 s squeeze at the top'],
    incrementKg: LEGS,
  },
  'seated-leg-curl': {
    id: 'seated-leg-curl',
    name: 'Seated leg curl',
    muscles: { primary: ['hamstrings'] },
    incrementKg: LEGS,
  },
  'lying-leg-curl': {
    id: 'lying-leg-curl',
    name: 'Lying leg curl',
    muscles: { primary: ['hamstrings'] },
    incrementKg: LEGS,
  },
  'calf-raise-leg-press': {
    id: 'calf-raise-leg-press',
    name: 'Calf raise on the leg press',
    muscles: { primary: ['calves'] },
    cues: ['2 s stretch at the bottom'],
    incrementKg: LEGS,
  },
  'seated-calf-raise': {
    id: 'seated-calf-raise',
    name: 'Seated calf raise',
    muscles: { primary: ['calves'] },
    incrementKg: LEGS,
  },
  rdl: {
    id: 'rdl',
    name: 'Romanian deadlift',
    muscles: { primary: ['hamstrings', 'glutes'] },
    cues: ['Neutral spine', 'Stop the moment the lower back takes over', 'Hard cap 80 kg'],
    incrementKg: UPPER,
    maxLoadKg: 80,
    sensitive: 'back',
    swaps: [
      { to: 'back-extension-45', prescription: { repMin: 12, repMax: 15 } },
      { to: 'cable-pull-through', prescription: { repMin: 12, repMax: 15 } },
    ],
  },
  'back-extension-45': {
    id: 'back-extension-45',
    name: '45° back extension',
    muscles: { primary: ['hamstrings', 'glutes'] },
    cues: ['Bodyweight or a light plate'],
    incrementKg: UPPER,
    sensitive: 'back',
  },
  'cable-pull-through': {
    id: 'cable-pull-through',
    name: 'Cable pull-through',
    muscles: { primary: ['glutes', 'hamstrings'] },
    incrementKg: UPPER,
    sensitive: 'back',
  },
  'hip-thrust-machine': {
    id: 'hip-thrust-machine',
    name: 'Seated hip thrust machine',
    muscles: { primary: ['glutes'] },
    cues: ['2 s squeeze at the top'],
    incrementKg: LEGS,
  },

  // Core
  'cable-crunch': {
    id: 'cable-crunch',
    name: 'Cable crunch or crunch machine',
    muscles: { primary: ['core'] },
    incrementKg: UPPER,
  },
  'pallof-press': {
    id: 'pallof-press',
    name: 'Pallof press (cable)',
    muscles: { primary: ['core'] },
    incrementKg: UPPER,
    perSide: true,
  },
} satisfies Record<string, Exercise>

export type ExerciseId = keyof typeof EXERCISES

export function getExercise(id: string): Exercise {
  const exercise = (EXERCISES as Record<string, Exercise>)[id]
  if (!exercise) throw new Error(`Unknown exercise: ${id}`)
  return exercise
}
