import type { HipDB } from '../db/db';
import type { Entry, HipFeel, Session } from '../db/types';
import { LB_TO_KG, loadKg, mid } from './parse';

export const HIP_FEEL: Record<HipFeel, { label: string; color: string }> = {
  5: { label: 'Very good', color: '#2e7d32' },
  4: { label: 'Good', color: '#7cc47f' },
  3: { label: 'Neutral', color: '#9e9e9e' },
  2: { label: 'Pinchy', color: '#f08c00' },
  1: { label: 'Sore', color: '#e03131' },
};
export const FEELS: HipFeel[] = [5, 4, 3, 2, 1];

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** ISO date `days` before `iso` (local dates, no time zone shifts). */
export function shiftISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(y, m - 1, d + days);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

/**
 * The day to ask about: the latest session date in the 2 days before today with
 * an unrated next-day feel. All sessions on that date share the answer, since it
 * describes the hip the morning after, not one session.
 */
export function nextDayTarget(sessions: Session[], today: string, dismissed?: string): Session[] {
  const from = shiftISO(today, -2);
  const recent = sessions.filter((s) => s.date < today && s.date >= from);
  const latest = recent.map((s) => s.date).sort().pop();
  if (!latest || latest === dismissed) return [];
  const sameDay = recent.filter((s) => s.date === latest);
  return sameDay.some((s) => s.hipFeelNextDay) ? [] : sameDay;
}

/** kg × sets × reps (per side; lb converted). Undefined for bodyweight, band, holds or missing numbers. */
export function volumeKg(e: Entry): number | undefined {
  if (e.dose.holdS) return undefined;
  const kg = loadKg(e.load), sets = mid(e.sets), reps = mid(e.dose);
  return kg !== undefined && sets !== undefined && reps !== undefined ? kg * sets * reps : undefined;
}

/** Time under tension in seconds for holds (sets × hold). */
export function holdTotalS(e: Entry): number | undefined {
  if (!e.dose.holdS) return undefined;
  return (mid(e.sets) ?? 1) * e.dose.holdS;
}

export function formatEntry(e: Entry): string {
  const parts = [e.load.raw || '—'];
  const sets = e.sets.raw && e.sets.raw !== '–' ? e.sets.raw : '';
  const dose = e.dose.raw && e.dose.raw !== '–' ? e.dose.raw : '';
  if (sets || dose) parts.push([sets, dose].filter(Boolean).join(' × '));
  return parts.join(' · ');
}

const EXPORT_VERSION = 1;

export async function exportJSON(db: HipDB): Promise<string> {
  const tables: Record<string, unknown[]> = {};
  for (const t of db.tables) tables[t.name] = await t.toArray();
  return JSON.stringify({ app: 'hip-log', version: EXPORT_VERSION, exportedAt: new Date().toISOString(), tables }, null, 1);
}

/** Replaces everything with the contents of an export. */
export async function importJSON(db: HipDB, json: string): Promise<void> {
  const data = JSON.parse(json);
  if (data?.app !== 'hip-log' || typeof data.tables !== 'object') throw new Error('Not a hip-log export file');
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) {
      await t.clear();
      const rows = data.tables[t.name];
      if (Array.isArray(rows) && rows.length) await t.bulkAdd(rows);
    }
  });
}

/** Flat CSV of every logged exercise, for analysis in Python / a spreadsheet. */
export async function exportEntriesCSV(db: HipDB): Promise<string> {
  const [entries, sessions, exercises] = await Promise.all([db.entries.toArray(), db.sessions.toArray(), db.exercises.toArray()]);
  const sById = new Map(sessions.map((s) => [s.id!, s] as [number, Session]));
  const exById = new Map(exercises.map((x) => [x.id!, x]));
  const header = ['date', 'session_types', 'exercise', 'parent_exercise', 'load_raw', 'load_kind', 'load_min', 'load_max', 'kg_min', 'kg_max', 'sets_raw', 'sets_min', 'sets_max', 'dose_raw', 'reps_min', 'reps_max', 'hold_s', 'per_side', 'hip_feel', 'hip_feel_label', 'pain_location', 'session_hip_feel', 'session_rpe', 'next_day_feel', 'notes'];
  const toKg = (v: number | undefined, kind: string) => (v === undefined ? undefined : kind === 'kg' ? v : kind === 'lb' ? Math.round(v * LB_TO_KG * 10) / 10 : undefined);
  const esc = (v: unknown) => {
    const s = v === undefined || v === null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = entries
    .map((e) => ({ e, s: sById.get(e.sessionId) }))
    .sort((a, b) => (a.s?.date ?? '').localeCompare(b.s?.date ?? '') || a.e.order - b.e.order)
    .map(({ e, s }) => {
      const ex = exById.get(e.exerciseId);
      const parent = ex?.variantOf ? exById.get(ex.variantOf) : undefined;
      return [s?.date, s?.types.join('+'), ex?.name, parent?.name, e.load.raw, e.load.kind, e.load.min, e.load.max, toKg(e.load.min, e.load.kind), toKg(e.load.max, e.load.kind), e.sets.raw, e.sets.min, e.sets.max, e.dose.raw, e.dose.min, e.dose.max, e.dose.holdS, e.perSide, e.hipFeel, e.hipFeel ? HIP_FEEL[e.hipFeel].label : '', e.painLocation?.join('+'), s?.hipFeel, s?.rpe, s?.hipFeelNextDay, e.notes]
        .map(esc)
        .join(',');
    });
  return [header.join(','), ...rows].join('\n');
}

export function download(filename: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
