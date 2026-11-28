import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { db } from '../db/db';
import type { Exercise, HipFeel, WatchTag } from '../db/types';
import { HIP_FEEL, formatEntry, holdTotalS, volumeKg } from '../lib/data';
import { mid } from '../lib/parse';
import { Chips, ExercisePicker, FeelBadge, WATCH_TAGS, formatDate } from '../components/ui';

type Metric = 'load' | 'volume' | 'hold';

export function ProgressPage({ exerciseId, onSelect }: { exerciseId?: number; onSelect: (id: number | undefined) => void }) {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray());
  const entries = useLiveQuery(() => db.entries.toArray());
  const sessions = useLiveQuery(() => db.sessions.toArray());
  const [text, setText] = useState('');
  const [withVariants, setWithVariants] = useState(true);
  const [metric, setMetric] = useState<Metric>('load');
  const [tags, setTags] = useState<WatchTag[]>([]);

  const dateOf = useMemo(() => new Map((sessions ?? []).map((s) => [s.id!, s.date])), [sessions]);

  if (!exercises || !entries || !sessions) return null;
  const ex = exercises.find((x) => x.id === exerciseId);

  return (
    <div className="page">
      <ExercisePicker
        exercises={exercises}
        text={ex && !text ? ex.name : text}
        onText={(t, m) => {
          setText(t);
          if (m) {
            onSelect(m.id);
            setText('');
          }
        }}
        placeholder="Pick an exercise…"
      />
      {ex ? (
        <ExerciseProgress
          ex={ex}
          exercises={exercises}
          entries={entries}
          dateOf={dateOf}
          withVariants={withVariants}
          setWithVariants={setWithVariants}
          metric={metric}
          setMetric={setMetric}
          onClear={() => onSelect(undefined)}
        />
      ) : (
        <FeelSummary exercises={exercises} entries={entries} dateOf={dateOf} tags={tags} setTags={setTags} onSelect={onSelect} />
      )}
    </div>
  );
}

function ExerciseProgress(props: {
  ex: Exercise;
  exercises: Exercise[];
  entries: import('../db/types').Entry[];
  dateOf: Map<number, string>;
  withVariants: boolean;
  setWithVariants: (v: boolean) => void;
  metric: Metric;
  setMetric: (m: Metric) => void;
  onClear: () => void;
}) {
  const { ex, exercises, entries, dateOf, withVariants, metric } = props;
  const variantIds = exercises.filter((v) => v.variantOf === ex.id).map((v) => v.id!);
  const ids = new Set([ex.id!, ...(withVariants ? variantIds : [])]);
  const nameOf = (id: number) => exercises.find((x) => x.id === id)?.name ?? '';

  const rows = entries
    .filter((e) => ids.has(e.exerciseId))
    .map((e) => ({ e, date: dateOf.get(e.sessionId) ?? '' }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.e.order - b.e.order);

  const data = rows.map(({ e, date }, i) => ({
    key: i,
    date: formatDate(date),
    feel: e.hipFeel,
    value: metric === 'load' ? (e.load.kind === 'kg' ? mid(e.load) : undefined) : metric === 'volume' ? volumeKg(e) : holdTotalS(e),
    variant: e.exerciseId !== ex.id ? nameOf(e.exerciseId) : '',
  }));
  const unit = metric === 'load' ? 'kg' : metric === 'volume' ? 'kg·reps' : 's';

  return (
    <>
      <div className="row between">
        <h2>{ex.name}</h2>
        <button className="link small" onClick={props.onClear}>
          All exercises
        </button>
      </div>
      {ex.cues && <p className="small muted">{ex.cues}</p>}
      <div className="row gap wrap">
        {variantIds.length > 0 && (
          <label className="row gap-s">
            <input type="checkbox" checked={withVariants} onChange={(e) => props.setWithVariants(e.target.checked)} /> Include {variantIds.length} variant(s)
          </label>
        )}
        <select value={metric} onChange={(e) => props.setMetric(e.target.value as Metric)}>
          <option value="load">Load (kg, range midpoint)</option>
          <option value="volume">Volume per side (kg × sets × reps)</option>
          <option value="hold">Hold time (sets × s)</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <p className="muted">Not logged yet.</p>
      ) : (
        <>
          <div className="chart">
            <ResponsiveContainer width="100%" height={240}>
              <ComposedChart data={data} margin={{ top: 10, right: 0, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="var(--grid)" vertical={false} />
                <XAxis dataKey="key" tickFormatter={(k) => data[k]?.date ?? ''} tick={{ fontSize: 11 }} />
                <YAxis yAxisId="v" tick={{ fontSize: 11 }} />
                <YAxis yAxisId="feel" orientation="right" domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 11 }} width={24} />
                <Tooltip
                  labelFormatter={(k) => `${data[k as number]?.date}${data[k as number]?.variant ? ` · ${data[k as number].variant}` : ''}`}
                  formatter={(v, n) => (n === 'feel' ? [HIP_FEEL[v as HipFeel]?.label, 'Hip feel'] : [`${v} ${unit}`, metric])}
                />
                <Bar yAxisId="v" dataKey="value" fill="var(--bar)" radius={[3, 3, 0, 0]} />
                <Line
                  yAxisId="feel"
                  dataKey="feel"
                  stroke="var(--fg-muted)"
                  strokeWidth={1.5}
                  connectNulls
                  dot={(p: { cx?: number; cy?: number; payload?: { feel?: HipFeel }; index?: number }) => (
                    <circle key={p.index} cx={p.cx} cy={p.cy} r={6} fill={p.payload?.feel ? HIP_FEEL[p.payload.feel].color : 'transparent'} stroke="var(--bg)" strokeWidth={1.5} />
                  )}
                />
              </ComposedChart>
            </ResponsiveContainer>
            <div className="small muted">Bars: {metric} ({unit}). Dots: hip feel (right axis, 5 = very good).</div>
          </div>
          <ul className="list tight">
            {[...rows].reverse().map(({ e, date }) => (
              <li key={e.id} className="entry">
                <div className="row between top">
                  <span>
                    {formatDate(date)}
                    {e.exerciseId !== ex.id && <span className="muted small"> · {nameOf(e.exerciseId)}</span>}
                  </span>
                  <FeelBadge value={e.hipFeel} />
                </div>
                <div className="small muted">
                  {formatEntry(e)}
                  {e.notes ? ` · ${e.notes}` : ''}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Which exercises make the hip feel good or bad: average feel per exercise, worst first. */
function FeelSummary(props: {
  exercises: Exercise[];
  entries: import('../db/types').Entry[];
  dateOf: Map<number, string>;
  tags: WatchTag[];
  setTags: (t: WatchTag[]) => void;
  onSelect: (id: number) => void;
}) {
  const { exercises, entries, dateOf, tags } = props;
  const stats = exercises
    .filter((x) => tags.every((t) => x.watchTags.includes(t)))
    .map((x) => {
      const es = entries.filter((e) => e.exerciseId === x.id && e.hipFeel).sort((a, b) => (dateOf.get(a.sessionId) ?? '').localeCompare(dateOf.get(b.sessionId) ?? ''));
      const feels = es.map((e) => e.hipFeel!);
      return { x, n: feels.length, avg: feels.reduce((a, b) => a + b, 0) / (feels.length || 1), last: feels[feels.length - 1] as HipFeel | undefined };
    })
    .filter((s) => s.n > 0)
    .sort((a, b) => a.avg - b.avg || b.n - a.n);

  return (
    <>
      <h2>Hip feel by exercise</h2>
      <p className="small muted">Worst average first. Filter to FAI-sensitive positions:</p>
      <Chips<WatchTag> options={[...WATCH_TAGS]} value={tags} onChange={props.setTags} />
      {stats.length === 0 && <p className="muted">Nothing logged with a hip feel yet.</p>}
      <table className="table">
        <thead>
          <tr>
            <th>Exercise</th>
            <th>Avg</th>
            <th>n</th>
            <th>Last</th>
          </tr>
        </thead>
        <tbody>
          {stats.map(({ x, n, avg, last }) => (
            <tr key={x.id} className="clickable" onClick={() => props.onSelect(x.id!)}>
              <td>{x.name}</td>
              <td>
                <b style={{ color: HIP_FEEL[Math.round(avg) as HipFeel].color }}>{avg.toFixed(1)}</b>
              </td>
              <td>{n}</td>
              <td>
                <FeelBadge value={last} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
