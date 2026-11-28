import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { progressionFlag, stepLabel, suggestNextStep } from '../lib/run';
import { FeelBadge, formatDate } from '../components/ui';

export function RunPage({ onOpenSession }: { onOpenSession: (id: number) => void }) {
  const steps = useLiveQuery(() => db.runSteps.orderBy('step').toArray());
  const logs = useLiveQuery(() => db.runLogs.toArray());
  const sessions = useLiveQuery(() => db.sessions.toArray());
  if (!steps || !logs || !sessions) return null;

  const dateOf = new Map(sessions.map((s) => [s.id!, s.date]));
  const ordered = [...logs].sort((a, b) => (dateOf.get(a.sessionId) ?? '').localeCompare(dateOf.get(b.sessionId) ?? ''));
  const next = suggestNextStep(ordered, steps.length);
  const cleared = new Set(ordered.filter((l) => l.completed && !l.symptoms).map((l) => l.step));
  const weeks = [...new Set(steps.map((s) => s.week))];
  const recentCadence = ordered.filter((l) => l.cadence).slice(-1)[0]?.cadence;

  return (
    <div className="page">
      <section className="card">
        <h3>Next workout: #{next}</h3>
        <p>{stepLabel(steps[next - 1])}, plus a 5′ walk before and after.</p>
        <p className="small muted">
          To log it, create a session and tick <b>Run</b>.{recentCadence ? ` Last cadence: ${recentCadence} spm.` : ''}
        </p>
      </section>

      <section className="card">
        <h3>Program</h3>
        {weeks.map((w) => (
          <div key={w} className="week">
            <div className="label">Week {w}</div>
            <div className="steps">
              {steps
                .filter((s) => s.week === w)
                .map((s) => (
                  <span key={s.step} className={`step ${cleared.has(s.step) ? 'done' : ''} ${s.step === next ? 'next' : ''}`} title={`#${s.step}`}>
                    {stepLabel(s)}
                  </span>
                ))}
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <h3>History</h3>
        {ordered.length === 0 && <p className="muted">No runs yet.</p>}
        <ul className="list tight">
          {[...ordered].reverse().map((l) => {
            const i = ordered.indexOf(l);
            return (
              <li key={l.id} className="entry clickable" onClick={() => onOpenSession(l.sessionId)}>
                <div className="row between top">
                  <span>
                    {formatDate(dateOf.get(l.sessionId) ?? '')} · #{l.step} <span className="muted small">{progressionFlag(ordered[i - 1], l)}</span>
                  </span>
                  <FeelBadge value={l.hipFeel} />
                </div>
                <div className="small muted">
                  {stepLabel(steps[l.step - 1])} · {l.completed ? 'completed' : 'stopped early'}
                  {l.symptoms ? ' · symptoms' : ''}
                  {l.cadence ? ` · ${l.cadence} spm` : ''}
                  {l.notes ? ` · ${l.notes}` : ''}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card small">
        <h3>Rules</h3>
        <ul>
          <li>Start and end with a 5-min walk.</li>
          <li>Symptoms → go back one workout, repeat it, or skip one or two runs.</li>
          <li>Run 4–6×/week on a flat, firm surface. No hills.</li>
          <li>Cross-train (bike, aqua-jogging) to fill the week.</li>
          <li>Cadence 170–190 spm, building 150 → 160 → 170. Short, light steps.</li>
        </ul>
      </section>
    </div>
  );
}
