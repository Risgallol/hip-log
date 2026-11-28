import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Entry, Exercise, HipFeel, PainLocation, Session, SessionType } from '../db/types';
import { parseDose, parseLoad, parseRange } from '../lib/parse';
import { formatEntry } from '../lib/data';
import { stepLabel, stepTotalMin, suggestNextStep } from '../lib/run';
import { Chips, ExercisePicker, FeelBadge, FeelPicker, PAIN_LOCATIONS, SESSION_TYPES } from '../components/ui';

export function SessionEditor({ sessionId, onBack }: { sessionId: number; onBack: () => void }) {
  const session = useLiveQuery(() => db.sessions.get(sessionId), [sessionId]);
  if (!session) return null;
  const update = (patch: Partial<Session>) => db.sessions.update(sessionId, patch);

  async function remove() {
    if (!confirm('Delete this session and everything logged in it?')) return;
    await db.transaction('rw', [db.sessions, db.entries, db.routineLogs, db.runLogs], async () => {
      await db.entries.where('sessionId').equals(sessionId).delete();
      await db.routineLogs.where('sessionId').equals(sessionId).delete();
      await db.runLogs.where('sessionId').equals(sessionId).delete();
      await db.sessions.delete(sessionId);
    });
    onBack();
  }

  return (
    <div className="page">
      <button className="link" onClick={onBack}>
        ← Sessions
      </button>
      <section className="card">
        <label>
          Date
          <input type="date" value={session.date} onChange={(e) => e.target.value && update({ date: e.target.value })} />
        </label>
        <div className="label">What did this session include?</div>
        <Chips<SessionType> options={[...SESSION_TYPES]} value={session.types} onChange={(types) => update({ types })} />
      </section>

      <RoutinePanel sessionId={sessionId} types={session.types} />
      {session.types.includes('run') && <RunPanel sessionId={sessionId} date={session.date} />}
      <EntriesPanel sessionId={sessionId} />

      <section className="card">
        <h3>Session notes</h3>
        <textarea rows={3} value={session.notes ?? ''} onChange={(e) => update({ notes: e.target.value })} placeholder="Sleep, stress, anything unusual…" />
        <div className="label">Hip the next day</div>
        <FeelPicker value={session.hipFeelNextDay} onChange={(v) => update({ hipFeelNextDay: v })} />
      </section>

      <button className="danger block" onClick={remove}>
        Delete session
      </button>
    </div>
  );
}

/** Physio routine: one tap logs the whole thing; untick what you skipped. */
function RoutinePanel({ sessionId, types }: { sessionId: number; types: SessionType[] }) {
  const routines = useLiveQuery(() => db.routines.toArray());
  const logs = useLiveQuery(() => db.routineLogs.where('sessionId').equals(sessionId).toArray(), [sessionId]);
  const exercises = useLiveQuery(() => db.exercises.toArray());
  if (!routines || !logs || !exercises) return null;
  const exName = (id: number) => exercises.find((x) => x.id === id)?.name ?? '?';

  return (
    <>
      {routines.filter((r) => types.includes(r.sessionType)).map((r) => {
        const log = logs.find((l) => l.routineId === r.id);
        return (
          <section key={r.id} className="card">
            <div className="row between">
              <h3>{r.name}</h3>
              {log ? (
                <button className="link small" onClick={() => db.routineLogs.delete(log.id!)}>
                  Undo
                </button>
              ) : (
                <button className="primary" onClick={() => db.routineLogs.add({ sessionId, routineId: r.id!, skipped: [] })}>
                  Done ✓
                </button>
              )}
            </div>
            <ul className="checklist">
              {r.items.map((it) => {
                const done = log ? !log.skipped.includes(it.exerciseId) : false;
                return (
                  <li key={it.exerciseId}>
                    <label className="row gap-s top">
                      <input
                        type="checkbox"
                        checked={done}
                        disabled={!log}
                        onChange={() =>
                          log &&
                          db.routineLogs.update(log.id!, {
                            skipped: done ? [...log.skipped, it.exerciseId] : log.skipped.filter((x) => x !== it.exerciseId),
                          })
                        }
                      />
                      <span>
                        {exName(it.exerciseId)} {it.dose && <span className="muted">· {it.dose}</span>}
                        {it.cues && <span className="small muted block">{it.cues}</span>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {log && <input value={log.notes ?? ''} placeholder="Routine notes" onChange={(e) => db.routineLogs.update(log.id!, { notes: e.target.value })} />}
          </section>
        );
      })}
    </>
  );
}

/** Return-to-run: suggests the next workout from previous runs. */
function RunPanel({ sessionId, date }: { sessionId: number; date: string }) {
  const steps = useLiveQuery(() => db.runSteps.orderBy('step').toArray());
  const log = useLiveQuery(() => db.runLogs.where('sessionId').equals(sessionId).first(), [sessionId]);
  // Previous runs = runs in sessions dated before this one.
  const suggested = useLiveQuery(async () => {
    const sessions = await db.sessions.where('date').below(date).toArray();
    const order = new Map(sessions.map((s) => [s.id!, s.date]));
    const prev = (await db.runLogs.toArray()).filter((r) => order.has(r.sessionId)).sort((a, b) => order.get(a.sessionId)!.localeCompare(order.get(b.sessionId)!));
    return suggestNextStep(prev, 40);
  }, [date]);
  if (!steps || suggested === undefined) return null;
  const s = steps.find((x) => x.step === (log?.step ?? suggested));

  return (
    <section className="card">
      <h3>Run</h3>
      {!log ? (
        <>
          <p>
            Suggested: <b>#{suggested}</b> — {s && stepLabel(s)} <span className="muted">(~{s && stepTotalMin(s)} min with 5′ walk each end)</span>
          </p>
          <button className="primary" onClick={() => db.runLogs.add({ sessionId, step: suggested, completed: true, symptoms: false })}>
            Log this run
          </button>
        </>
      ) : (
        <div className="stack">
          <label>
            Workout
            <select value={log.step} onChange={(e) => db.runLogs.update(log.id!, { step: Number(e.target.value) })}>
              {steps.map((x) => (
                <option key={x.step} value={x.step}>
                  #{x.step} · Wk{x.week} · {stepLabel(x)}
                  {x.step === suggested ? ' (suggested)' : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="row gap">
            <label className="row gap-s">
              <input type="checkbox" checked={log.completed} onChange={(e) => db.runLogs.update(log.id!, { completed: e.target.checked })} /> Completed
            </label>
            <label className="row gap-s">
              <input type="checkbox" checked={log.symptoms} onChange={(e) => db.runLogs.update(log.id!, { symptoms: e.target.checked })} /> Symptoms
            </label>
          </div>
          <label>
            Cadence (steps/min)
            <input type="number" inputMode="numeric" value={log.cadence ?? ''} onChange={(e) => db.runLogs.update(log.id!, { cadence: e.target.value ? Number(e.target.value) : undefined })} placeholder="target 170–190" />
          </label>
          <div className="label">Hip feel</div>
          <FeelPicker value={log.hipFeel} onChange={(v) => db.runLogs.update(log.id!, { hipFeel: v })} />
          <input value={log.notes ?? ''} placeholder="Surface, how it went…" onChange={(e) => db.runLogs.update(log.id!, { notes: e.target.value })} />
          <button className="link small" onClick={() => db.runLogs.delete(log.id!)}>
            Remove run
          </button>
        </div>
      )}
    </section>
  );
}

interface Draft {
  id?: number;
  exerciseText: string;
  exercise?: Exercise;
  load: string;
  sets: string;
  dose: string;
  perSide: boolean;
  hipFeel?: HipFeel;
  painLocation: PainLocation[];
  notes: string;
}
const emptyDraft = (): Draft => ({ exerciseText: '', load: '', sets: '', dose: '', perSide: true, painLocation: [], notes: '' });

function EntriesPanel({ sessionId }: { sessionId: number }) {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray());
  const entries = useLiveQuery(() => db.entries.where('sessionId').equals(sessionId).sortBy('order'), [sessionId]);
  const [draft, setDraft] = useState<Draft | null>(null);
  if (!exercises || !entries) return null;
  const exName = (id: number) => exercises.find((x) => x.id === id)?.name ?? '?';

  /** Picking an exercise pre-fills from the last time it was logged. */
  async function pick(text: string, match?: Exercise) {
    setDraft((d) => d && { ...d, exerciseText: text, exercise: match });
    if (!match || draft?.id) return;
    const prev = (await db.entries.where('exerciseId').equals(match.id!).toArray()).filter((e) => e.sessionId !== sessionId);
    const sessions = new Map((await db.sessions.bulkGet(prev.map((p) => p.sessionId))).map((s) => [s?.id, s?.date ?? '']));
    const last = prev.sort((a, b) => (sessions.get(b.sessionId) ?? '').localeCompare(sessions.get(a.sessionId) ?? ''))[0];
    setDraft((d) => d && { ...d, perSide: last?.perSide ?? match.perSide, load: last?.load.raw ?? '', sets: last?.sets.raw ?? '', dose: last?.dose.raw ?? '' });
  }

  async function save() {
    if (!draft) return;
    let exercise = draft.exercise;
    const name = draft.exerciseText.trim();
    if (!exercise) {
      if (!name || !confirm(`“${name}” isn't in the library. Add it? (You can categorize it later in Library.)`)) return;
      const id = (await db.exercises.add({ name, categoryIds: [], equipmentIds: [], perSide: draft.perSide, watchTags: [] })) as number;
      exercise = (await db.exercises.get(id))!;
    }
    const { perSide: dosePerSide, ...dose } = parseDose(draft.dose);
    const row: Omit<Entry, 'id' | 'order'> = {
      sessionId,
      exerciseId: exercise.id!,
      load: parseLoad(draft.load),
      sets: { ...parseRange(draft.sets), raw: draft.sets.trim() },
      dose,
      perSide: draft.perSide || dosePerSide,
      hipFeel: draft.hipFeel,
      painLocation: draft.painLocation.length ? draft.painLocation : undefined,
      notes: draft.notes.trim() || undefined,
    };
    if (draft.id) await db.entries.update(draft.id, row);
    else await db.entries.add({ ...row, order: entries!.length ? Math.max(...entries!.map((e) => e.order)) + 1 : 0 });
    setDraft(null);
  }

  function edit(e: Entry) {
    setDraft({
      id: e.id,
      exerciseText: exName(e.exerciseId),
      exercise: exercises!.find((x) => x.id === e.exerciseId),
      load: e.load.raw,
      sets: e.sets.raw,
      dose: e.dose.raw,
      perSide: e.perSide,
      hipFeel: e.hipFeel,
      painLocation: e.painLocation ?? [],
      notes: e.notes ?? '',
    });
  }

  return (
    <section className="card">
      <h3>Exercises</h3>
      <ul className="list tight">
        {entries.map((e) => (
          <li key={e.id} className="entry clickable" onClick={() => edit(e)}>
            <div className="row between top">
              <span>{exName(e.exerciseId)}</span>
              <FeelBadge value={e.hipFeel} />
            </div>
            <div className="small muted">
              {formatEntry(e)}
              {e.perSide && !/side/i.test(e.dose.raw) ? ' · per side' : ''}
              {e.painLocation?.length ? ` · ${e.painLocation.join(', ')}` : ''}
              {e.notes ? ` · ${e.notes}` : ''}
            </div>
          </li>
        ))}
      </ul>

      {!draft ? (
        <button className="block" onClick={() => setDraft(emptyDraft())}>
          + Add exercise
        </button>
      ) : (
        <div className="stack draft">
          <ExercisePicker exercises={exercises} text={draft.exerciseText} onText={pick} />
          {draft.exercise?.cues && <div className="small muted">{draft.exercise.cues}</div>}
          <div className="grid3">
            <label>
              Load
              <input value={draft.load} onChange={(e) => setDraft({ ...draft, load: e.target.value })} placeholder="16, 16–18, BW, Band" />
            </label>
            <label>
              Sets
              <input value={draft.sets} onChange={(e) => setDraft({ ...draft, sets: e.target.value })} placeholder="3, 2–3" />
            </label>
            <label>
              Reps / hold
              <input value={draft.dose} onChange={(e) => setDraft({ ...draft, dose: e.target.value })} placeholder="10, 45 s" />
            </label>
          </div>
          <label className="row gap-s">
            <input type="checkbox" checked={draft.perSide} onChange={(e) => setDraft({ ...draft, perSide: e.target.checked })} /> Per side (dose is for each side)
          </label>
          <div className="label">Hip feel</div>
          <FeelPicker value={draft.hipFeel} onChange={(v) => setDraft({ ...draft, hipFeel: v })} />
          <div className="label">Where (optional)</div>
          <Chips<PainLocation> options={[...PAIN_LOCATIONS]} value={draft.painLocation} onChange={(painLocation) => setDraft({ ...draft, painLocation })} />
          <input value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="Notes" />
          <div className="row gap">
            <button className="primary" onClick={save} disabled={!draft.exerciseText.trim()}>
              {draft.id ? 'Save' : 'Add'}
            </button>
            <button onClick={() => setDraft(null)}>Cancel</button>
            {draft.id && (
              <button
                className="danger"
                onClick={async () => {
                  await db.entries.delete(draft.id!);
                  setDraft(null);
                }}
              >
                Delete
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
