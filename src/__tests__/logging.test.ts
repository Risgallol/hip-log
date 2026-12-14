import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { HipDB } from '../db/db';
import { ensureSeeded } from '../db/seed';
import { loadKg, parseLoad } from '../lib/parse';
import { nextDayTarget, volumeKg } from '../lib/data';
import type { Entry, Session } from '../db/types';

describe('lb loads', () => {
  it('reads pounds in the unit typed and converts for charts', () => {
    expect(parseLoad('10pds')).toEqual({ kind: 'lb', min: 10, max: 10, raw: '10pds' });
    expect(parseLoad('40 lb')).toMatchObject({ kind: 'lb', min: 40 });
    expect(parseLoad('25–30 lbs')).toMatchObject({ kind: 'lb', min: 25, max: 30 });
    expect(parseLoad('20#')).toMatchObject({ kind: 'lb', min: 20 });
    expect(parseLoad('16 kg')).toMatchObject({ kind: 'kg', min: 16 });
    expect(loadKg(parseLoad('10pds'))).toBe(4.5);
    expect(loadKg(parseLoad('16'))).toBe(16);
    expect(loadKg(parseLoad('BW'))).toBeUndefined();
  });

  it('treats bare band resistance words as a band', () => {
    expect(parseLoad('heavy')).toEqual({ kind: 'band', band: 'heavy', raw: 'heavy' });
    expect(parseLoad('X-heavy')).toMatchObject({ kind: 'band' });
    expect(parseLoad('heavy band')).toMatchObject({ kind: 'band', band: 'heavy' });
  });

  it('converts lb volume to kg', () => {
    const e = { load: parseLoad('10 lb'), sets: { min: 2, max: 2, raw: '2' }, dose: { min: 10, max: 10, raw: '10' } } as Entry;
    expect(volumeKg(e)).toBe(90);
  });

  it('migrates existing lb and band-word entries, idempotently', async () => {
    const db = new HipDB('test-lb-migration');
    await ensureSeeded(db);
    const sessionId = (await db.sessions.add({ date: '2026-12-14', types: ['gym'] })) as number;
    const base = { sessionId, exerciseId: 1, order: 0, sets: { raw: '' }, dose: { raw: '' }, perSide: false };
    const lbId = (await db.entries.add({ ...base, load: { kind: 'kg', min: 40, max: 40, raw: '40pds' } })) as number;
    const bandId = (await db.entries.add({ ...base, load: { kind: 'bw', raw: 'Heavy' } })) as number;
    const kgId = (await db.entries.add({ ...base, load: { kind: 'kg', min: 16, max: 16, raw: '16' } })) as number;
    await ensureSeeded(db);
    await ensureSeeded(db);
    expect((await db.entries.get(lbId))!.load).toMatchObject({ kind: 'lb', min: 40 });
    expect((await db.entries.get(bandId))!.load).toMatchObject({ kind: 'band', band: 'Heavy' });
    expect((await db.entries.get(kgId))!.load).toMatchObject({ kind: 'kg', min: 16 });
  });
});

describe('next-day prompt', () => {
  const s = (id: number, date: string, extra: Partial<Session> = {}): Session => ({ id, date, types: ['gym'], ...extra });
  it('asks about the latest unrated day in the last 2 days', () => {
    const sessions = [s(1, '2026-12-11'), s(2, '2026-12-14'), s(3, '2026-12-14', { types: ['morning'] })];
    expect(nextDayTarget(sessions, '2026-12-15').map((x) => x.id)).toEqual([2, 3]);
  });
  it('skips rated, dismissed, same-day and older sessions', () => {
    expect(nextDayTarget([s(1, '2026-12-14', { hipFeelNextDay: 4 })], '2026-12-15')).toEqual([]);
    expect(nextDayTarget([s(1, '2026-12-14')], '2026-12-15', '2026-12-14')).toEqual([]);
    expect(nextDayTarget([s(1, '2026-12-15')], '2026-12-15')).toEqual([]);
    expect(nextDayTarget([s(1, '2026-12-12')], '2026-12-15')).toEqual([]);
    expect(nextDayTarget([s(1, '2026-12-13')], '2026-12-15').map((x) => x.id)).toEqual([1]);
  });
});
