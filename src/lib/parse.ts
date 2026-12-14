import type { Dose, Load, Range } from '../db/types';

// Free-text inputs keep the gym-sheet feel ("16–18", "BW", "45 s /side") and
// are parsed into numbers for charts. The raw text is always stored too.

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const RANGE_RE = new RegExp(`${NUM}(?:\\s*[–—-]\\s*${NUM})?`);
const toNum = (s: string) => Number(s.replace(',', '.'));

/** "16" → {16,16}; "16–18" → {16,18}; "–" or "" → {}. */
export function parseRange(raw: string): Range {
  const m = raw.trim().match(RANGE_RE);
  if (!m) return {};
  const min = toNum(m[1]);
  const max = m[2] !== undefined ? toNum(m[2]) : min;
  return { min, max };
}

const LB_RE = /\d\s*(lbs?|pds?|pounds?|#)|\b(lbs?|pds?|pounds?)\b/i;
/** Band resistance words typed without "band" ("heavy", "x-heavy"). */
const BAND_WORD_RE = /^(extra[\s-]?|x[\s-]?)?(light|medium|heavy)$/i;

/**
 * "BW", "Band (red)", "heavy", "16", "16–18 kg", "10pds", "40 lb".
 * Numbers stay in the unit typed (lb or kg, kg by default). Anything without a number counts as bodyweight.
 */
export function parseLoad(raw: string): Load {
  const s = raw.trim();
  if (/band/i.test(s) || BAND_WORD_RE.test(s)) {
    const band = s.replace(/band/i, '').replace(/[()]/g, '').trim();
    return { kind: 'band', band: band || undefined, raw: s };
  }
  const r = parseRange(s);
  if (r.min !== undefined) return { kind: LB_RE.test(s) ? 'lb' : 'kg', ...r, raw: s };
  return { kind: 'bw', raw: s };
}

export const LB_TO_KG = 0.45359237;

/** Midpoint load in kg (lb converted); undefined for bodyweight, band or no number. */
export function loadKg(l: Load): number | undefined {
  const m = mid(l);
  if (m === undefined) return undefined;
  if (l.kind === 'kg') return m;
  if (l.kind === 'lb') return Math.round(m * LB_TO_KG * 10) / 10;
  return undefined;
}

/** "10", "8–12", "10 /side", "45 s /side", "30 s hold". */
export function parseDose(raw: string): Dose & { perSide: boolean } {
  const s = raw.trim();
  const perSide = /(\/\s*side|each side|per side|\/\s*leg)/i.test(s);
  const hold = s.match(new RegExp(`${NUM}\\s*(s|sec|secs|seconds)\\b`, 'i'));
  if (hold) return { holdS: toNum(hold[1]), raw: s, perSide };
  const min = s.match(new RegExp(`${NUM}\\s*min\\b`, 'i'));
  if (min) return { holdS: toNum(min[1]) * 60, raw: s, perSide };
  return { ...parseRange(s), raw: s, perSide };
}

export const mid = (r: Range): number | undefined =>
  r.min === undefined ? undefined : (r.min + (r.max ?? r.min)) / 2;
