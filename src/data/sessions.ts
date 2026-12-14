import type { SessionId } from '../lib/schedule.ts'
import type { ExerciseId } from './exercises.ts'

/** Transcribed from docs/training-plan.md. When the plan doc changes, update this file to match. */

export type Rpe = number | readonly [number, number]

export type Prescription = {
  exerciseId: ExerciseId
  sets: number
  repMin: number
  repMax: number
  /** Absent where the plan gives none (light rehab work). */
  rpe?: Rpe
  restSec: number
  /** Key lifts are logged set by set; the rest get one tick for the whole exercise. */
  key?: boolean
}

export type PlanSession = {
  id: Exclude<SessionId, 'rest'>
  name: string
  focus: string
  prep: string[]
  exercises: Prescription[]
}

const CUFF_PREP = (lastItem: string) => [
  'Cable external rotation 2 × 15 each arm (light)',
  'Scaption raise 2 × 12 (light)',
  lastItem,
]
const PULL_PREP = ['Dead bug 2 × 8 each side', 'Band pull-apart 2 × 15']
const CORE_PREP = [
  'Bird dog 2 × 6 each side (3 s hold)',
  'Side plank 2 × 20–30 s each side',
  'Dead bug 2 × 8 each side',
]

export const PLAN_SESSIONS: Record<PlanSession['id'], PlanSession> = {
  'push-a': {
    id: 'push-a',
    name: 'Push A',
    focus: 'Chest, heavy',
    prep: CUFF_PREP('1 light set of pec deck'),
    exercises: [
      { exerciseId: 'bench-press', sets: 3, repMin: 5, repMax: 8, rpe: 8, restSec: 180, key: true },
      { exerciseId: 'incline-machine-press', sets: 3, repMin: 8, repMax: 10, rpe: 8, restSec: 120, key: true },
      { exerciseId: 'pec-deck', sets: 3, repMin: 12, repMax: 15, rpe: 9, restSec: 75 },
      { exerciseId: 'cable-lateral-raise', sets: 3, repMin: 12, repMax: 15, rpe: 9, restSec: 60 },
      { exerciseId: 'rope-pushdown', sets: 3, repMin: 10, repMax: 12, rpe: 9, restSec: 60 },
      { exerciseId: 'cross-body-triceps-ext', sets: 2, repMin: 12, repMax: 15, rpe: 9, restSec: 45 },
      { exerciseId: 'face-pull', sets: 2, repMin: 15, repMax: 15, rpe: 7, restSec: 45 },
    ],
  },
  'pull-a': {
    id: 'pull-a',
    name: 'Pull A',
    focus: 'Back thickness',
    prep: PULL_PREP,
    exercises: [
      { exerciseId: 'chest-supported-row', sets: 3, repMin: 6, repMax: 10, rpe: 8, restSec: 120, key: true },
      { exerciseId: 'lat-pulldown', sets: 3, repMin: 8, repMax: 10, rpe: 8, restSec: 120, key: true },
      { exerciseId: 'seated-cable-row', sets: 3, repMin: 10, repMax: 12, rpe: 9, restSec: 90 },
      { exerciseId: 'reverse-pec-deck', sets: 3, repMin: 12, repMax: 15, rpe: 9, restSec: 60 },
      { exerciseId: 'face-pull', sets: 3, repMin: 15, repMax: 15, rpe: 8, restSec: 45 },
      { exerciseId: 'preacher-curl', sets: 3, repMin: 8, repMax: 12, rpe: 9, restSec: 75 },
      { exerciseId: 'hammer-curl', sets: 2, repMin: 10, repMax: 12, rpe: 9, restSec: 60 },
    ],
  },
  'legs-a': {
    id: 'legs-a',
    name: 'Legs A',
    focus: 'Quads',
    prep: CORE_PREP,
    exercises: [
      { exerciseId: 'pendulum-squat', sets: 3, repMin: 6, repMax: 10, rpe: 8, restSec: 180, key: true },
      { exerciseId: 'leg-press-quad', sets: 3, repMin: 10, repMax: 12, rpe: [8, 9], restSec: 120, key: true },
      { exerciseId: 'leg-extension', sets: 3, repMin: 12, repMax: 15, rpe: 9, restSec: 75 },
      { exerciseId: 'seated-leg-curl', sets: 3, repMin: 10, repMax: 12, rpe: 9, restSec: 75 },
      { exerciseId: 'calf-raise-leg-press', sets: 4, repMin: 12, repMax: 15, rpe: 9, restSec: 60 },
      { exerciseId: 'cable-crunch', sets: 3, repMin: 12, repMax: 15, rpe: 8, restSec: 60 },
    ],
  },
  'push-b': {
    id: 'push-b',
    name: 'Push B',
    focus: 'Upper chest and volume',
    prep: CUFF_PREP('1 light set of cable fly'),
    exercises: [
      { exerciseId: 'machine-chest-press', sets: 3, repMin: 6, repMax: 10, rpe: 8, restSec: 150, key: true },
      { exerciseId: 'smith-incline-press', sets: 3, repMin: 8, repMax: 10, rpe: 8, restSec: 120, key: true },
      { exerciseId: 'low-high-cable-fly', sets: 3, repMin: 12, repMax: 15, rpe: 9, restSec: 75 },
      { exerciseId: 'cable-lateral-raise', sets: 3, repMin: 12, repMax: 15, rpe: 9, restSec: 60 },
      { exerciseId: 'v-bar-pushdown', sets: 3, repMin: 8, repMax: 12, rpe: 9, restSec: 60 },
      { exerciseId: 'reverse-pec-deck', sets: 2, repMin: 15, repMax: 15, rpe: 8, restSec: 45 },
      { exerciseId: 'side-lying-er', sets: 2, repMin: 15, repMax: 15, restSec: 30 },
    ],
  },
  'pull-b': {
    id: 'pull-b',
    name: 'Pull B',
    focus: 'Lats and width',
    prep: PULL_PREP,
    exercises: [
      { exerciseId: 'pull-up', sets: 3, repMin: 6, repMax: 8, rpe: [8, 9], restSec: 150, key: true },
      { exerciseId: 'single-arm-machine-row', sets: 3, repMin: 8, repMax: 12, rpe: 8, restSec: 90, key: true },
      { exerciseId: 'close-grip-pulldown', sets: 3, repMin: 10, repMax: 12, rpe: 9, restSec: 90 },
      { exerciseId: 'straight-arm-pulldown', sets: 2, repMin: 12, repMax: 15, rpe: 9, restSec: 60 },
      { exerciseId: 'reverse-pec-deck', sets: 2, repMin: 15, repMax: 15, rpe: 9, restSec: 60 },
      { exerciseId: 'ez-bar-curl', sets: 3, repMin: 8, repMax: 12, rpe: 9, restSec: 75 },
      { exerciseId: 'bayesian-curl', sets: 2, repMin: 12, repMax: 15, rpe: 9, restSec: 60 },
      { exerciseId: 'cable-er', sets: 2, repMin: 15, repMax: 15, restSec: 30 },
    ],
  },
  'legs-b': {
    id: 'legs-b',
    name: 'Legs B',
    focus: 'Glutes and hamstrings',
    prep: CORE_PREP,
    exercises: [
      { exerciseId: 'rdl', sets: 3, repMin: 8, repMax: 10, rpe: [7, 8], restSec: 150, key: true },
      { exerciseId: 'hip-thrust-machine', sets: 3, repMin: 8, repMax: 12, rpe: [8, 9], restSec: 120, key: true },
      { exerciseId: 'leg-press-glute', sets: 3, repMin: 10, repMax: 12, rpe: 8, restSec: 120, key: true },
      { exerciseId: 'lying-leg-curl', sets: 3, repMin: 10, repMax: 12, rpe: 9, restSec: 75 },
      { exerciseId: 'seated-calf-raise', sets: 4, repMin: 10, repMax: 15, rpe: 9, restSec: 60 },
      { exerciseId: 'pallof-press', sets: 2, repMin: 10, repMax: 10, restSec: 45 },
    ],
  },
}

/** Incline treadmill walk after lifting: 10–12% incline, 5–5.5 km/h. */
export const CARDIO_NAME = 'Incline treadmill walk'
