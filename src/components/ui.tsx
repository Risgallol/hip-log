import { useId, type CSSProperties } from 'react';
import type { Exercise, HipFeel } from '../db/types';
import { FEELS, HIP_FEEL } from '../lib/data';

/** Five coloured buttons matching the old sheet's dropdown. Tap the selected one again to clear. */
export function FeelPicker({ value, onChange, compact }: { value?: HipFeel; onChange: (v: HipFeel | undefined) => void; compact?: boolean }) {
  return (
    <div className="feel-picker" role="radiogroup" aria-label="Hip feel">
      {FEELS.map((f) => (
        <button
          key={f}
          type="button"
          role="radio"
          aria-checked={value === f}
          className={value === f ? 'feel on' : 'feel'}
          style={{ '--feel': HIP_FEEL[f].color } as CSSProperties}
          onClick={() => onChange(value === f ? undefined : f)}
        >
          {compact ? f : HIP_FEEL[f].label}
        </button>
      ))}
    </div>
  );
}

const RPE_LABELS: Record<number, string> = { 0: 'Rest', 1: 'Very easy', 2: 'Easy', 3: 'Moderate', 4: 'Somewhat hard', 5: 'Hard', 6: 'Hard', 7: 'Very hard', 8: 'Very hard', 9: 'Very very hard', 10: 'Maximal' };

/** Borg CR10 effort, 0 to 10. Tap the selected one again to clear. */
export function RpePicker({ value, onChange }: { value?: number; onChange: (v: number | undefined) => void }) {
  return (
    <div>
      <div className="rpe-picker" role="radiogroup" aria-label="Perceived effort">
        {Array.from({ length: 11 }, (_, n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} className={value === n ? 'rpe on' : 'rpe'} onClick={() => onChange(value === n ? undefined : n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="small muted">{value === undefined ? '0 = rest, 10 = maximal' : `${value}: ${RPE_LABELS[value]}`}</div>
    </div>
  );
}

export function FeelBadge({ value }: { value?: HipFeel }) {
  if (!value) return <span className="badge muted">no feel</span>;
  return (
    <span className="badge" style={{ background: HIP_FEEL[value].color }}>
      {HIP_FEEL[value].label}
    </span>
  );
}

/** Multi-select toggle chips. */
export function Chips<T extends string | number>({ options, value, onChange }: { options: Array<{ value: T; label: string }>; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <div className="chips">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={String(o.value)} type="button" className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Type-to-search exercise picker (native datalist works well on phones).
 * Calls onPick with the matching exercise, or onCreate with the typed name if none matches.
 */
export function ExercisePicker({ exercises, text, onText, placeholder }: { exercises: Exercise[]; text: string; onText: (t: string, match?: Exercise) => void; placeholder?: string }) {
  const listId = useId();
  return (
    <>
      <input
        list={listId}
        value={text}
        placeholder={placeholder ?? 'Search exercises…'}
        onChange={(e) => {
          const t = e.target.value;
          onText(t, exercises.find((x) => x.name.toLowerCase() === t.trim().toLowerCase()));
        }}
      />
      <datalist id={listId}>
        {exercises.map((x) => (
          <option key={x.id} value={x.name} />
        ))}
      </datalist>
    </>
  );
}

export const SESSION_TYPES = [
  { value: 'morning', label: 'Morning routine' },
  { value: 'physio', label: 'Physio routine' },
  { value: 'plyo', label: 'Plyo' },
  { value: 'gym', label: 'Gym' },
  { value: 'run', label: 'Run' },
  { value: 'bike', label: 'Bike' },
  { value: 'swim', label: 'Swim' },
  { value: 'yoga', label: 'Yoga' },
  { value: 'other', label: 'Other' },
] as const;

export const WATCH_TAGS = [
  { value: 'deep-flexion', label: 'Deep flexion' },
  { value: 'flexion-ir', label: 'Flexion + IR' },
  { value: 'end-range', label: 'End-range' },
] as const;

export const PAIN_LOCATIONS = [
  { value: 'anterior', label: 'Anterior' },
  { value: 'gluteal', label: 'Gluteal' },
  { value: 'lateral', label: 'Lateral' },
  { value: 'groin', label: 'Groin' },
] as const;

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
