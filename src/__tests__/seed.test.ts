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
    expect(await db.categories.count()).toBe(14);
    // 63 library (Clamshell once) + 17 gym + 7 physio
    expect(await db.exercises.count()).toBe(87);
    expect(await db.sessions.count()).toBe(2);
    expect(await db.entries.count()).toBe(18);
    expect(await db.runSteps.count()).toBe(40);
    const routine = (await db.routines.toArray())[0];
    expect(routine.items).toHaveLength(7);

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
    expect(await b.exercises.count()).toBe(87);
  });
});
