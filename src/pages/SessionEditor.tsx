import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Entry, Exercise, HipFeel, PainLocation, Routine, RoutineLog, RoutineLogItem, Session, SessionType } from '../db/types';
import { parseDose, parseLoad, parseRange } from '../lib/parse';
import { formatEntry } from '../lib/data';
import { stepLabel, stepRunMin, stepTotalMin, suggestNextStep } from '../lib/run';
import { Chips, ExercisePicker, FeelBadge, FeelPicker, PAIN_LOCATIONS, RpePicker, SESSION_TYPES } from '../components/ui';

export function SessionEditor({ sessionId, onBack }: { sessionId: number; onBack: () => void }) {
  const session = useLiveQuery(() => db.sessions.get(sessionId), [sessionId]);
  if (!session) return null;
  const update = (patch: Partial<Session>) => db.sessions.update(sessionId, patch);

  /** Ticking Run creates the run log straight away, so a run session always has run data. */
  async function setTypes(types: SessionType[]) {
    await update({ types });
    if (types.includes('run') && !session!.types.includes('run')) await ensureRunLog(sessionId, session!.date);
  }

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
        <Chips<SessionType> options={[...SESSION_TYPES]} value={session.types} onChange={setTypes} />
      </section>

      <section className="card">
        <h3>Hip feel this session</h3>
        <p className="small muted">One tap for the whole session. Rate single exercises only when one stands out.</p>
        <FeelPicker value={session.hipFeel} onChange={(v) => update({ hipFeel: v })} />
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

/**
 * Routines (physio, morning): tick items one by one or all at once, and adjust
 * sets / reps for this session. Defaults come from the routine template.
 */
function RoutinePanel({ sessionId, types }: { sessionId: number; types: SessionType[] }) {
  const routines = useLiveQuery(() => db.routines.toArray());
  const logs = useLiveQuery(() => db.routineLogs.where('sessionId').equals(sessionId).toArray(), [sessionId]);
  const exercises = useLiveQuery(() => db.exercises.toArray());
  if (!routines || !logs || !exercises) return null;
  const exName = (id: number) => exercises.find((x) => x.id === id)?.name ?? '?';

  /** Log state for every template item, falling back to the template's defaults. */
  const itemsFor = (r: Routine, log?: RoutineLog): RoutineLogItem[] =>
    r.items.map((it) => log?.items.find((x) => x.exerciseId === it.exerciseId) ?? { exerciseId: it.exerciseId, done: false, sets: it.sets, reps: it.reps });

  /**
   * Creates the log on first touch, so a single checkbox works without a "start" step.
   * Re-reads the log inside a transaction so quick taps can't create duplicates.
   */
  const write = (r: Routine, change: (items: RoutineLogItem[]) => RoutineLogItem[]) =>
    db.transaction('rw', db.routineLogs, async () => {
      const log = await db.routineLogs.where('sessionId').equals(sessionId).filter((l) => l.routineId === r.id).first();
      const items = change(itemsFor(r, log));
      if (log) await db.routineLogs.update(log.id!, { items });
      else await db.routineLogs.add({ sessionId, routineId: r.id!, items });
    });

  return (
    <>
      {routines
        .filter((r) => types.includes(r.sessionType))
        .map((r) => {
          const log = logs.find((l) => l.routineId === r.id);
          const items = itemsFor(r, log);
          const patch = (exerciseId: number, p: Partial<RoutineLogItem>) => write(r, (cur) => cur.map((x) => (x.exerciseId === exerciseId ? { ...x, ...p } : x)));
          const doneCount = items.filter((x) => x.done).length;
          const differsFromDefault = r.items.some((it, i) => (items[i].sets ?? '') !== (it.sets ?? '') || (items[i].reps ?? '') !== (it.reps ?? ''));
          return (
            <section key={r.id} className="card">
              <div className="row between">
                <h3>
                  {r.name} <span className="muted small">{doneCount}/{items.length}</span>
                </h3>
                {doneCount < items.length ? (
                  <button className="primary" onClick={() => write(r, (cur) => cur.map((x) => ({ ...x, done: true })))}>
                    All done ✓
                  </button>
                ) : (
                  <button className="link small" onClick={() => write(r, (cur) => cur.map((x) => ({ ...x, done: false })))}>
                    Untick all
                  </button>
                )}
              </div>
              <ul className="checklist">
                {r.items.map((it, i) => {
                  const li = items[i];
                  return (
                    <li key={it.exerciseId} className="routine-item">
                      <label className="row gap-s top">
                        <input type="checkbox" checked={li.done} onChange={() => patch(it.exerciseId, { done: !li.done })} />
                        <span>
                          {exName(it.exerciseId)}
                          {it.cues && <span className="small muted block">{it.cues}</span>}
                        </span>
                      </label>
                      <div className="row gap-s dose-inputs">
                        <CommitInput label="Sets" value={li.sets ?? ''} placeholder="sets" onCommit={(sets) => patch(it.exerciseId, { sets })} />
                        <span className="muted">×</span>
                        <CommitInput label="Reps or hold" value={li.reps ?? ''} placeholder="reps / hold" onCommit={(reps) => patch(it.exerciseId, { reps })} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              {log && differsFromDefault && (
                <button
                  className="link small"
                  onClick={() => db.routines.update(r.id!, { items: r.items.map((it, i) => ({ ...it, sets: items[i].sets, reps: items[i].reps })) })}
                >
                  Save these sets/reps as the new defaults
                </button>
              )}
              {log && <input value={log.notes ?? ''} placeholder="Routine notes" onChange={(e) => db.routineLogs.update(log.id!, { notes: e.target.value })} />}
            </section>
          );
        })}
    </>
  );
}

/** Text input that keeps local state while typing and saves on blur, so async DB writes can't eat keystrokes. */
function CommitInput({ value, onCommit, label, placeholder }: { value: string; onCommit: (v: string) => void; label: string; placeholder?: string }) {
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : value;
  return (
    <input
      aria-label={label}
      value={shown}
      placeholder={placeholder}
      onFocus={() => {
        setText(value);
        setFocused(true);
      }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        setFocused(false);
        if (text !== value) onCommit(text);
      }}
    />
  );
}

/** Next program step for a session on `date`, from runs in earlier sessions. */
async function suggestedStepFor(date: string): Promise<number> {
  const sessions = await db.sessions.where('date').below(date).toArray();
  const order = new Map(sessions.map((s) => [s.id!, s.date]));
  const prev = (await db.runLogs.toArray()).filter((r) => order.has(r.sessionId)).sort((a, b) => order.get(a.sessionId)!.localeCompare(order.get(b.sessionId)!));
  return suggestNextStep(prev, await db.runSteps.count());
}

async function newRunLog(sessionId: number, step: number) {
  const s = await db.runSteps.get(step);
  await db.runLogs.add({ sessionId, step, completed: true, symptoms: false, durationMin: s ? stepRunMin(s) : undefined });
}

async function ensureRunLog(sessionId: number, date: string) {
  const step = await suggestedStepFor(date);
  await db.transaction('rw', db.runLogs, db.runSteps, async () => {
    if (!(await db.runLogs.where('sessionId').equals(sessionId).first())) await newRunLog(sessionId, step);
  });
}

const numOrUndef = (v: string) => (v.trim() === '' ? undefined : Number(v.replace(',', '.')));

/** Return-to-run: suggests the next workout from previous runs. */
function RunPanel({ sessionId, date }: { sessionId: number; date: string }) {
  const steps = useLiveQuery(() => db.runSteps.orderBy('step').toArray());
  const log = useLiveQuery(() => db.runLogs.where('sessionId').equals(sessionId).first(), [sessionId]);
  // Previous runs = runs in sessions dated before this one.
  const suggested = useLiveQuery(() => suggestedStepFor(date), [date]);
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
          <button className="primary" onClick={() => newRunLog(sessionId, suggested)}>
            Log this run
          </button>
        </>
      ) : (
        <div className="stack">
          <label>
            Workout
            <select
              value={log.step}
              onChange={(e) => {
                const step = Number(e.target.value);
                const next = steps.find((x) => x.step === step);
                // Keep duration in step with the workout unless it was edited by hand.
                const wasDefault = !s || log.durationMin === undefined || log.durationMin === stepRunMin(s);
                db.runLogs.update(log.id!, { step, ...(wasDefault && next ? { durationMin: stepRunMin(next) } : {}) });
              }}
            >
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
          {!log.completed && s && !s.continuousMin && (
            <label>
              Intervals done (of {s.reps})
              <input type="number" inputMode="numeric" value={log.intervalsDone ?? ''} onChange={(e) => db.runLogs.update(log.id!, { intervalsDone: numOrUndef(e.target.value) })} />
            </label>
          )}
          <div className="grid2">
            <label>
              Running time (min)
              <input type="number" inputMode="decimal" value={log.durationMin ?? ''} onChange={(e) => db.runLogs.update(log.id!, { durationMin: numOrUndef(e.target.value) })} />
            </label>
            <label>
              Distance (km)
              <input type="number" inputMode="decimal" step="0.1" value={log.distanceKm ?? ''} onChange={(e) => db.runLogs.update(log.id!, { distanceKm: numOrUndef(e.target.value) })} placeholder="optional" />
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
  rpe?: number;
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
      rpe: draft.rpe,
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
      rpe: e.rpe,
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
              {e.rpe !== undefined ? ` · RPE ${e.rpe}` : ''}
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
          <div className="label">Perceived effort</div>
          <RpePicker value={draft.rpe} onChange={(v) => setDraft({ ...draft, rpe: v })} />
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
