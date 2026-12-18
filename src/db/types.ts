// Core data model. See README "Data model" for the reasoning behind each choice.

/** Ordinal hip-feel scale. Higher is better, so averages and charts read naturally. */
export type HipFeel = 1 | 2 | 3 | 4 | 5;

/** A session can be several of these at once (e.g. physio routine + gym + run). */
export type SessionType = 'morning' | 'physio' | 'plyo' | 'gym' | 'run' | 'bike' | 'swim' | 'yoga' | 'other';

/** Movements to keep an eye on with cam FAI / labral tear. */
export type WatchTag = 'deep-flexion' | 'flexion-ir' | 'end-range';

export type PainLocation = 'anterior' | 'gluteal' | 'lateral' | 'groin';

export interface Category {
  id?: number;
  name: string;
}

export interface Equipment {
  id?: number;
  name: string;
  location: 'home' | 'gym' | 'both';
}

export interface Exercise {
  id?: number;
  name: string;
  /** Parent exercise this is a variant of (one level deep). */
  variantOf?: number;
  /** Many-to-many: Clamshell is both Abduction and External rotation. */
  categoryIds: number[];
  equipmentIds: number[];
  /** Default for new log entries; he trains both sides. */
  perSide: boolean;
  watchTags: WatchTag[];
  cues?: string;
}

/** A number or a range ("16–18", "2–3"). min === max for a single value. */
export interface Range {
  min?: number;
  max?: number;
}

/** 'lb' keeps the number as typed (pounds); use loadKg() for charts and volume. */
export type LoadKind = 'kg' | 'lb' | 'bw' | 'band';

export interface Load extends Range {
  kind: LoadKind;
  /** Band colour / resistance, free text. */
  band?: string;
  /** Exactly what was typed, so nothing is lost by parsing. */
  raw: string;
}

export interface Dose extends Range {
  /** Reps live in min/max; holds in holdS (seconds). */
  holdS?: number;
  raw: string;
}

export interface Session {
  id?: number;
  /** Local date, YYYY-MM-DD. */
  date: string;
  types: SessionType[];
  notes?: string;
  /** One-tap overall hip feel for the session: the primary outcome. Per-entry feel is optional detail. */
  hipFeel?: HipFeel;
  /** Optional check the next day: often the more telling signal. */
  hipFeelNextDay?: HipFeel;
}

/** One exercise performed within a session. */
export interface Entry {
  id?: number;
  sessionId: number;
  exerciseId: number;
  order: number;
  load: Load;
  sets: Range & { raw: string };
  dose: Dose;
  perSide: boolean;
  hipFeel?: HipFeel;
  /** Perceived effort for this exercise, Borg CR10 (0 = rest, 10 = maximal). Separates "hard" from "hurt". */
  rpe?: number;
  painLocation?: PainLocation[];
  notes?: string;
}

export interface RoutineItem {
  exerciseId: number;
  /** Prescribed dose as written by the physio, e.g. "2×8 each side". */
  dose: string;
  /** Default sets / reps pre-filled in each log; editable ("Save as default"). */
  sets?: string;
  reps?: string;
  cues?: string;
}

/** What was actually done for one routine item in one session. */
export interface RoutineLogItem {
  exerciseId: number;
  done: boolean;
  sets?: string;
  reps?: string;
}

/** A template ticked off in one go (e.g. the physio pre-workout routine). */
export interface Routine {
  id?: number;
  name: string;
  /** The session type that shows this routine (e.g. 'physio', 'morning'). */
  sessionType: SessionType;
  items: RoutineItem[];
}

export interface RoutineLog {
  id?: number;
  sessionId: number;
  routineId: number;
  items: RoutineLogItem[];
  /** v1 field: skipped exercise ids. Migrated to `items` on start. */
  skipped?: number[];
  notes?: string;
}

/** One workout of the return-to-run interval program. */
export interface RunProgramStep {
  step: number;
  week: number;
  /** Interval workouts: reps × (runMin run / walkMin walk). */
  reps?: number;
  runMin?: number;
  walkMin?: number;
  /** Continuous run workouts. */
  continuousMin?: number;
}

export interface RunLog {
  id?: number;
  sessionId: number;
  step: number;
  completed: boolean;
  /** Symptoms during or after: next suggestion goes back one workout. */
  symptoms: boolean;
  cadence?: number;
  /** Actual running time in minutes, excluding the warm-up / cool-down walks. Pre-filled from the step. */
  durationMin?: number;
  /** Interval workouts stopped early: how many of the prescribed reps were done. */
  intervalsDone?: number;
  distanceKm?: number;
  hipFeel?: HipFeel;
  notes?: string;
}
