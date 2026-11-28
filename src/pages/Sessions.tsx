import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { HipFeel, SessionType } from '../db/types';
import { HIP_FEEL, todayISO } from '../lib/data';
import { FeelBadge, SESSION_TYPES, formatDate } from '../components/ui';

const typeLabel = (t: SessionType) => SESSION_TYPES.find((x) => x.value === t)?.label ?? t;

export function SessionsPage({ onOpen }: { onOpen: (id: number) => void }) {
  const sessions = useLiveQuery(() => db.sessions.orderBy('date').reverse().toArray());
  const entries = useLiveQuery(() => db.entries.toArray());
  const runLogs = useLiveQuery(() => db.runLogs.toArray());
  const routineLogs = useLiveQuery(() => db.routineLogs.toArray());

  async function create(types: SessionType[]) {
    const id = (await db.sessions.add({ date: todayISO(), types })) as number;
    onOpen(id);
  }

  if (!sessions || !entries) return null;

  return (
    <div className="page">
      <div className="row gap">
        {/* Default workout: physio routine is done before every workout. */}
        <button className="primary block" onClick={() => create(['physio', 'gym'])}>
          + Workout
        </button>
        <button className="block" onClick={() => create(['morning'])}>
          + Morning routine
        </button>
      </div>
      {sessions.length === 0 && <p className="muted">No sessions yet.</p>}
      <ul className="list">
        {sessions.map((s) => {
          const es = entries.filter((e) => e.sessionId === s.id);
          const feels = es.map((e) => e.hipFeel).filter((f): f is HipFeel => !!f);
          const avg = feels.length ? feels.reduce((a, b) => a + b, 0) / feels.length : undefined;
          const worst = feels.length ? (Math.min(...feels) as HipFeel) : undefined;
          const run = runLogs?.find((r) => r.sessionId === s.id);
          const routines = routineLogs?.filter((r) => r.sessionId === s.id && r.items?.some((i) => i.done)) ?? [];
          return (
            <li key={s.id} className="card clickable" onClick={() => onOpen(s.id!)}>
              <div className="row between">
                <strong>{formatDate(s.date)}</strong>
                <div className="row gap-s">
                  {s.types.map((t) => (
                    <span key={t} className="tag">
                      {typeLabel(t)}
                    </span>
                  ))}
                </div>
              </div>
              <div className="row gap-s small muted wrap">
                {es.length > 0 && <span>{es.length} exercises</span>}
                {avg !== undefined && (
                  <span>
                    avg feel <b style={{ color: HIP_FEEL[Math.round(avg) as HipFeel].color }}>{avg.toFixed(1)}</b>
                  </span>
                )}
                {worst !== undefined && worst <= 2 && <FeelBadge value={worst} />}
                {routines.map((r) => {
                  const done = r.items.filter((i) => i.done).length;
                  return <span key={r.id}>routine {done === r.items.length ? '✓' : `${done}/${r.items.length}`}</span>;
                })}
                {run && <span>run #{run.step}{run.symptoms ? ' ⚠︎' : ''}</span>}
                {s.hipFeelNextDay && (
                  <span>
                    next day <FeelBadge value={s.hipFeelNextDay} />
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
