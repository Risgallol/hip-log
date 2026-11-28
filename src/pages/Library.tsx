import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Exercise, WatchTag } from '../db/types';
import { Chips, WATCH_TAGS } from '../components/ui';

export function LibraryPage({ onProgress }: { onProgress: (exerciseId: number) => void }) {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray());
  const categories = useLiveQuery(() => db.categories.toArray());
  const equipment = useLiveQuery(() => db.equipment.toArray());
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<number | ''>('');
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null);

  // Group: parents with their variants indented underneath, filtered by search/category.
  const groups = useMemo(() => {
    if (!exercises) return [];
    const match = (x: Exercise) => (!q || x.name.toLowerCase().includes(q.toLowerCase())) && (cat === '' || x.categoryIds.includes(cat));
    const parents = exercises.filter((x) => !x.variantOf);
    return parents
      .map((p) => ({ p, variants: exercises.filter((v) => v.variantOf === p.id) }))
      .filter(({ p, variants }) => match(p) || variants.some(match));
  }, [exercises, q, cat]);

  if (!exercises || !categories || !equipment) return null;
  const catName = (id: number) => categories.find((c) => c.id === id)?.name ?? '';

  if (editing) return <ExerciseForm initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />;

  const row = (x: Exercise, variant = false) => (
    <li key={x.id} className={variant ? 'ex variant' : 'ex'}>
      <div className="row between top">
        <button className="link left" onClick={() => onProgress(x.id!)}>
          {x.name}
        </button>
        <button className="link small" onClick={() => setEditing(x)}>
          Edit
        </button>
      </div>
      <div className="small muted">
        {x.categoryIds.map(catName).join(', ') || 'Uncategorized'}
        {x.watchTags.length > 0 && <span className="warn"> · ⚠︎ {x.watchTags.map((t) => WATCH_TAGS.find((w) => w.value === t)?.label).join(', ')}</span>}
      </div>
    </li>
  );

  return (
    <div className="page">
      <div className="row gap">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" />
        <select value={cat} onChange={(e) => setCat(e.target.value ? Number(e.target.value) : '')}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <button className="primary block" onClick={() => setEditing('new')}>
        + New exercise
      </button>
      <p className="small muted">{exercises.length} exercises. Tap a name for its progression.</p>
      <ul className="list tight">
        {groups.map(({ p, variants }) => (
          <li key={p.id} className="card">
            <ul className="list tight">
              {row(p)}
              {variants.map((v) => row(v, true))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExerciseForm({ initial, onDone }: { initial?: Exercise; onDone: () => void }) {
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray());
  const categories = useLiveQuery(() => db.categories.toArray());
  const equipment = useLiveQuery(() => db.equipment.toArray());
  const [x, setX] = useState<Exercise>(initial ?? { name: '', categoryIds: [], equipmentIds: [], perSide: true, watchTags: [] });
  const [error, setError] = useState('');
  if (!exercises || !categories || !equipment) return null;
  // Only top-level exercises can be parents (keeps variants one level deep).
  const parents = exercises.filter((e) => !e.variantOf && e.id !== x.id);

  async function save() {
    if (!x.name.trim()) return setError('Name required');
    try {
      const row = { ...x, name: x.name.trim(), cues: x.cues?.trim() || undefined };
      if (x.id) await db.exercises.put(row);
      else await db.exercises.add(row);
      onDone();
    } catch {
      setError('An exercise with that name already exists');
    }
  }

  return (
    <div className="page">
      <button className="link" onClick={onDone}>
        ← Library
      </button>
      <section className="card stack">
        <label>
          Name
          <input value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} />
        </label>
        <label>
          Variant of
          <select
            value={x.variantOf ?? ''}
            onChange={(e) => {
              const variantOf = e.target.value ? Number(e.target.value) : undefined;
              const parent = parents.find((p) => p.id === variantOf);
              // New variant with no categories yet: inherit the parent's.
              setX({ ...x, variantOf, categoryIds: x.categoryIds.length || !parent ? x.categoryIds : [...parent.categoryIds] });
            }}
          >
            <option value="">— (standalone)</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="label">Categories</div>
        <Chips<number> options={categories.map((c) => ({ value: c.id!, label: c.name }))} value={x.categoryIds} onChange={(categoryIds) => setX({ ...x, categoryIds })} />
        <div className="label">Equipment</div>
        <Chips<number> options={equipment.map((c) => ({ value: c.id!, label: c.name }))} value={x.equipmentIds} onChange={(equipmentIds) => setX({ ...x, equipmentIds })} />
        <div className="label">Watch (FAI-sensitive positions)</div>
        <Chips<WatchTag> options={[...WATCH_TAGS]} value={x.watchTags} onChange={(watchTags) => setX({ ...x, watchTags })} />
        <label className="row gap-s">
          <input type="checkbox" checked={x.perSide} onChange={(e) => setX({ ...x, perSide: e.target.checked })} /> Done per side by default
        </label>
        <label>
          Cues
          <textarea rows={2} value={x.cues ?? ''} onChange={(e) => setX({ ...x, cues: e.target.value })} />
        </label>
        {error && <div className="error">{error}</div>}
        <div className="row gap">
          <button className="primary" onClick={save}>
            Save
          </button>
          <button onClick={onDone}>Cancel</button>
        </div>
      </section>
    </div>
  );
}
