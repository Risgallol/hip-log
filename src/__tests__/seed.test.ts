import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { HipDB } from '../db/db';
import { ensureSeeded } from '../db/seed';
import { exportJSON, importJSON, volumeKg } from '../lib/data';

describe('seed', () => {
  it('seeds library, routine, run program and both sessions, idempotently', async () => {
    const db = new HipDB('test-seed');
    await ensureSeeded(db);
    await ensureSeeded(db);
    expect(await db.categories.count()).toBe(15);
    // 63 library (Clamshell once) + 17 gym + 7 physio
    // + 2 new for the morning routine + 5 plyo
    expect(await db.exercises.count()).toBe(94);
    expect(await db.sessions.count()).toBe(2);
    expect(await db.entries.count()).toBe(18);
    expect(await db.runSteps.count()).toBe(40);
    const [physio, morning, plyo] = await db.routines.toArray();
    expect(plyo.sessionType).toBe('plyo');
    expect(plyo.items).toHaveLength(5);
    expect(plyo.items[0]).toMatchObject({ sets: '3', reps: '6' });
    expect(physio.items).toHaveLength(7);
    expect(physio.sessionType).toBe('physio');
    expect(morning.sessionType).toBe('morning');
    expect(morning.items).toHaveLength(7);

    const clam = await db.exercises.where('name').equals('Clamshell').first();
    expect(clam!.categoryIds).toHaveLength(2);
    const variants = await db.exercises.where('variantOf').equals(clam!.id!).toArray();
    expect(variants.map((v) => v.name)).toEqual(['Modified side plank + clam']);

    const sts = await db.exercises.where('name').equals('Single-leg box sit-to-stand').first();
    const e = await db.entries.where('exerciseId').equals(sts!.id!).first();
    expect(e!.perSide).toBe(true);
    expect(volumeKg(e!)).toBe(480);
  });

  it('round-trips export/import', async () => {
    const a = new HipDB('test-a');
    await ensureSeeded(a);
    const json = await exportJSON(a);
    const b = new HipDB('test-b');
    await importJSON(b, json);
    expect(await b.entries.count()).toBe(18);
    expect(await b.exercises.count()).toBe(94);
  });
});

describe('migration from v1 data', () => {
  it('adds the morning routine and sessionType to an existing database', async () => {
    const db = new HipDB('test-migrate');
    await ensureSeeded(db);
    // Simulate a v1 database: no morning routine, physio routine without sessionType.
    await db.routines.where('name').anyOf('Morning foot routine', 'Plyo 1').delete();
    await db.exercises.where('name').equals('Flexed toe dorsiflexion').modify({ name: 'Loaded big toe extension — with dorsiflexion' });
    await db.routines.toCollection().modify((r) => {
      delete (r as { sessionType?: string }).sessionType;
    });
    await ensureSeeded(db);
    const routines = await db.routines.toArray();
    expect(routines.map((r) => r.sessionType).sort()).toEqual(['morning', 'physio', 'plyo']);
    expect(await db.exercises.where('name').equals('Flexed toe dorsiflexion').count()).toBe(1);
    expect(await db.exercises.where('name').equals('Loaded big toe extension — with dorsiflexion').count()).toBe(0);
    expect(await db.exercises.count()).toBe(94);
  });

  it('adds the plyo category, exercises and routine to an existing database once', async () => {
    const db = new HipDB('test-migrate-plyo');
    await ensureSeeded(db);
    await db.routines.where('name').equals('Plyo 1').delete();
    await db.categories.where('name').equals('Plyometrics').delete();
    await ensureSeeded(db);
    await ensureSeeded(db);
    expect(await db.categories.where('name').equals('Plyometrics').count()).toBe(1);
    expect(await db.routines.where('name').equals('Plyo 1').count()).toBe(1);
    expect(await db.exercises.count()).toBe(94);
  });
});

describe('routine sets/reps', () => {
  it('splits prescribed doses into default sets and reps', async () => {
    const { splitDose } = await import('../db/seed');
    expect(splitDose('2×8 each side')).toEqual({ sets: '2', reps: '8 each side' });
    expect(splitDose('1 × 1 min')).toEqual({ sets: '1', reps: '1 min' });
    expect(splitDose('1×15')).toEqual({ sets: '1', reps: '15' });
    expect(splitDose('')).toEqual({});
  });

  it('migrates v1 routine logs (skipped ids) to per-item state', async () => {
    const db = new HipDB('test-routine-log');
    await ensureSeeded(db);
    const physio = (await db.routines.toArray()).find((r) => r.sessionType === 'physio')!;
    expect(physio.items[0]).toMatchObject({ sets: '1', reps: '15' });
    const skippedId = physio.items[1].exerciseId;
    await db.routineLogs.add({ sessionId: 1, routineId: physio.id!, skipped: [skippedId] } as never);
    await ensureSeeded(db);
    const log = (await db.routineLogs.toArray())[0];
    expect(log.skipped).toBeUndefined();
    expect(log.items).toHaveLength(7);
    expect(log.items.filter((i) => !i.done).map((i) => i.exerciseId)).toEqual([skippedId]);
  });
});
