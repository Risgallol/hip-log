import Dexie, { type EntityTable } from 'dexie';
import type {
  Category,
  Entry,
  Equipment,
  Exercise,
  Routine,
  RoutineLog,
  RunLog,
  RunProgramStep,
  Session,
} from './types';

/**
 * IndexedDB via Dexie. Only fields we query or sort on are listed in the
 * schema strings; every other field is still stored. `*` = multi-entry index
 * (lets us query "all sessions with type run" or "all exercises in category X").
 */
export class HipDB extends Dexie {
  categories!: EntityTable<Category, 'id'>;
  equipment!: EntityTable<Equipment, 'id'>;
  exercises!: EntityTable<Exercise, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  entries!: EntityTable<Entry, 'id'>;
  routines!: EntityTable<Routine, 'id'>;
  routineLogs!: EntityTable<RoutineLog, 'id'>;
  runSteps!: EntityTable<RunProgramStep, 'step'>;
  runLogs!: EntityTable<RunLog, 'id'>;

  constructor(name = 'hip-log') {
    super(name);
    this.version(1).stores({
      categories: '++id, &name',
      equipment: '++id, &name',
      exercises: '++id, &name, variantOf, *categoryIds, *watchTags',
      sessions: '++id, date, *types',
      entries: '++id, sessionId, exerciseId',
      routines: '++id, &name',
      routineLogs: '++id, sessionId, routineId',
      runSteps: 'step, week',
      runLogs: '++id, sessionId, step',
    });
  }
}

export const db = new HipDB();
