import type { HipDB } from './db';
import type { Entry, Exercise, HipFeel, RoutineItem, WatchTag } from './types';
import { parseDose, parseLoad, parseRange } from '../lib/parse';
import { buildRunProgram } from '../lib/run';

// Seed data from the Hip Rehab Activity Tracker, the Hip Gym Tracker sheet
// and the physio's Nov 27 2026 prescription. Exercises reference categories,
// equipment and parents by name; ids are resolved at insert time.

export const CATEGORIES = [
  'Flexion',
  'Extension',
  'Abduction',
  'Adduction',
  'External rotation',
  'Internal rotation',
  'Multi-plane / compound',
  'Motor control / isometrics',
  'Core / pelvic stability',
  'Stretching',
  'Soft tissue release',
  'Ankle dorsiflexion',
  'Foot',
  'Joint mobilization',
  'Plyometrics',
] as const;
type Cat = (typeof CATEGORIES)[number];

export const EQUIPMENT = [
  ['Resistance band', 'home'],
  ['Balance pillow', 'home'],
  ['Lacrosse ball', 'home'],
  ['Foam roller', 'both'],
  ['Kettlebell', 'gym'],
  ['Dumbbell', 'gym'],
  ['Box / block', 'gym'],
  ['Yoga ball', 'gym'],
] as const;
type Eq = (typeof EQUIPMENT)[number][0];

interface ExSeed {
  name: string;
  cats?: Cat[]; // omitted on a variant → inherits the parent's
  equip?: Eq[];
  variantOf?: string;
  perSide?: boolean; // default true
  tags?: WatchTag[];
  cues?: string;
}

const B: Eq[] = ['Resistance band'];
const STRETCH: Pick<ExSeed, 'cats' | 'tags'> = { cats: ['Stretching'], tags: ['end-range'] };
const RELEASE: Pick<ExSeed, 'cats'> = { cats: ['Soft tissue release'] };

/** C. Hip Rehab Activity Tracker (64 items, Clamshell stored once in two categories). */
const LIBRARY: ExSeed[] = [
  { name: 'Standing hip flexion (march)', cats: ['Flexion'] },
  { name: 'Supine leg raise', cats: ['Flexion'] },

  { name: 'Glute bridge', cats: ['Extension'], perSide: false },
  { name: 'Donkey kick', cats: ['Extension'], equip: B },
  { name: 'Romanian deadlift', cats: ['Extension'], perSide: false, equip: ['Kettlebell', 'Dumbbell'] },
  { name: 'Single-leg RDL', cats: ['Extension'], equip: ['Kettlebell', 'Dumbbell'] },
  { name: 'Good morning', cats: ['Extension'], perSide: false },

  { name: 'Side-lying / standing abduction', cats: ['Abduction'], equip: B },
  { name: 'Side-lying leg lift — 2 positions', cats: ['Abduction'] },
  { name: 'Clamshell', cats: ['Abduction', 'External rotation'], equip: B },
  { name: 'Lateral band walk / crab walk', cats: ['Abduction'], equip: B, perSide: false },
  { name: 'Supine abductor press', cats: ['Abduction'], equip: B, perSide: false },

  { name: 'Side-lying adduction', cats: ['Adduction'] },
  { name: 'Copenhagen adduction', cats: ['Adduction'] },
  { name: 'Adductor squat', cats: ['Adduction'], perSide: false, tags: ['deep-flexion'] },

  { name: 'Side-lying external rotation', cats: ['External rotation'] },
  { name: 'Standing ER (fire hydrant)', cats: ['External rotation'], equip: B },

  { name: 'Side-lying internal rotation', cats: ['Internal rotation'] },
  { name: 'Standing IR', cats: ['Internal rotation'], equip: B },
  { name: 'Prone IR (band around ankles)', cats: ['Internal rotation'], equip: B },
  { name: 'Prone abducted IR — contract/relax', cats: ['Internal rotation'], equip: B },
  { name: 'Frog with IR — contract/relax', cats: ['Internal rotation'], equip: B, tags: ['end-range'] },

  { name: 'Monster walk', cats: ['Multi-plane / compound'], equip: B, perSide: false },
  { name: 'Squat / goblet squat', cats: ['Multi-plane / compound'], equip: ['Resistance band', 'Kettlebell'], perSide: false, tags: ['deep-flexion'] },
  { name: 'Lunge — split squat / rear lunge', cats: ['Multi-plane / compound'] },
  { name: 'Airplane', cats: ['Multi-plane / compound'] },
  { name: 'Single-leg stance on pillow', cats: ['Multi-plane / compound'], equip: ['Balance pillow'] },
  { name: 'Active frog pose', cats: ['Multi-plane / compound'], perSide: false, tags: ['end-range'] },
  { name: 'Banded ice skater', cats: ['Multi-plane / compound'], equip: B },

  { name: 'Standing glute squeezes', cats: ['Motor control / isometrics'], perSide: false },
  { name: 'Sitting hip isometrics — flex / abd / add', cats: ['Motor control / isometrics'] },
  { name: 'Sitting rotational isometrics', cats: ['Motor control / isometrics'] },
  { name: '90/90 isometrics', cats: ['Motor control / isometrics'], tags: ['flexion-ir'] },
  { name: '90/90 forward lean', cats: ['Motor control / isometrics'], tags: ['flexion-ir', 'end-range'] },
  { name: '90/90 abduction clinic', cats: ['Motor control / isometrics'] },

  { name: 'Leg fallout', cats: ['Core / pelvic stability'] },
  { name: 'Heel tap', cats: ['Core / pelvic stability'] },
  { name: 'Plank', cats: ['Core / pelvic stability'], perSide: false },
  { name: 'Bird dog', cats: ['Core / pelvic stability'] },
  { name: 'Pallof press', cats: ['Core / pelvic stability'], equip: B },

  { name: 'Quad stretch — side-lying / standing', ...STRETCH },
  { name: 'Hip flexor stretch — kneeling / standing', ...STRETCH },
  { name: 'Adductor stretch — goalie, frog, butterfly, spread eagle, standing, ballerina', ...STRETCH },
  { name: 'Hamstring stretch — supine band, doorway, standing, runner’s', ...STRETCH, equip: B },
  { name: 'Glute / rotator stretch — wall, pigeon variations', cats: ['Stretching'], tags: ['end-range', 'deep-flexion'] },
  { name: 'TFL / ITB stretch — kneeling, pretzel', ...STRETCH },

  { name: 'IT band / TFL release — foam roller', ...RELEASE, equip: ['Foam roller'] },
  { name: 'Hip flexor release — foam roller / ball', ...RELEASE, equip: ['Foam roller', 'Lacrosse ball'] },
  { name: 'Glute release — lacrosse ball', ...RELEASE, equip: ['Lacrosse ball'] },
  { name: 'Quad release', ...RELEASE, equip: ['Foam roller'] },
  { name: 'Adductor release', ...RELEASE, equip: ['Foam roller'] },
  { name: 'Hamstring release', ...RELEASE, equip: ['Foam roller'] },
  { name: 'Lower back release', ...RELEASE, equip: ['Foam roller'], perSide: false },

  { name: 'Wall-leaning peroneal isometrics', cats: ['Ankle dorsiflexion'] },
  { name: 'Flexed toe dorsiflexion', cats: ['Ankle dorsiflexion'] }, // was "Loaded big toe extension — with dorsiflexion"
  { name: 'Soleus slouch', cats: ['Ankle dorsiflexion'] },
  { name: 'Dorsiflexion end-range activation', cats: ['Ankle dorsiflexion'] },
  { name: 'Single-leg anterior reach', cats: ['Ankle dorsiflexion'] },

  { name: 'Towel toe crunches', cats: ['Foot'] },
  { name: 'Big toe press', cats: ['Foot'], equip: B },
  { name: 'Big toe extension', cats: ['Foot'], equip: B },
  { name: 'Arch squeezes', cats: ['Foot'], equip: B },
  { name: 'Calf raises — with heel squeeze', cats: ['Foot'] },
];

/** A. Gym exercises from the Hip Gym Tracker, linked to library parents where they overlap. */
const GYM: ExSeed[] = [
  { name: 'Elevated side plank – top leg on bench (Copenhagen)', variantOf: 'Copenhagen adduction', cats: ['Adduction', 'Core / pelvic stability'], equip: ['Box / block'] },
  { name: 'Elevated side plank – bottom leg on bench', cats: ['Abduction', 'Core / pelvic stability'], equip: ['Box / block'] },
  { name: 'Single-leg box sit-to-stand', cats: ['Multi-plane / compound'], equip: ['Box / block', 'Kettlebell'] },
  { name: 'Bulgarian split squat → high lunge twist', variantOf: 'Lunge — split squat / rear lunge', equip: ['Box / block', 'Kettlebell'], tags: ['deep-flexion'], cues: 'Rotate up into deep high lunge on box' },
  { name: 'Side-elevated deadlift', cats: ['Extension', 'Abduction'], equip: ['Box / block', 'Kettlebell'] },
  { name: 'Side-elevated deadlift — leg abducted on block', variantOf: 'Side-elevated deadlift' },
  { name: 'Side-elevated deadlift — leg straight on block', variantOf: 'Side-elevated deadlift' },
  { name: 'Toes-elevated deadlift', variantOf: 'Romanian deadlift', perSide: false, equip: ['Box / block', 'Kettlebell'] },
  { name: 'Single-leg RDL + roller squeeze + hip CARs', variantOf: 'Single-leg RDL', cats: ['Extension', 'Adduction', 'Motor control / isometrics'], equip: ['Foam roller'], cues: 'Roller between inner knee and wall; CARs on the free hip' },
  { name: 'Banded side walk', variantOf: 'Lateral band walk / crab walk', perSide: false, equip: B },
  { name: 'Banded march', variantOf: 'Standing hip flexion (march)', equip: B },
  { name: 'Yoga ball isometric – hip flexion', cats: ['Motor control / isometrics', 'Flexion'], equip: ['Yoga ball'] },
  { name: 'Yoga ball isometric – adduction (to the lateral side)', cats: ['Motor control / isometrics', 'Adduction'], equip: ['Yoga ball'] },
  { name: 'Single-leg bridge on block', variantOf: 'Glute bridge', perSide: true, equip: ['Box / block'] },
  { name: 'Lunge to march', variantOf: 'Lunge — split squat / rear lunge', equip: ['Kettlebell', 'Dumbbell'] },
  { name: 'Side squat', cats: ['Multi-plane / compound', 'Adduction'], equip: ['Kettlebell'], tags: ['deep-flexion'] },
  { name: 'Abs – yoga ball pass hands ↔ legs', cats: ['Core / pelvic stability'], perSide: false, equip: ['Yoga ball'] },
];

/** B. Physio pre-workout routine (Nov 27, 2026). */
const PHYSIO: Array<ExSeed & { dose: string }> = [
  { name: 'Ankle dorsiflexion mobilization (band)', cats: ['Ankle dorsiflexion'], equip: B, dose: '1×15', cues: 'Band-assisted' },
  { name: 'Hip traction, supine', cats: ['Joint mobilization'], equip: B, dose: '1 × 1 min', cues: 'Band at ankle pulling along leg line; other leg bent; move away to increase pull' },
  { name: 'Supine hip IR with lateral glide', cats: ['Joint mobilization', 'Internal rotation'], equip: B, tags: ['flexion-ir'], dose: '1×15', cues: 'Band at upper thigh/groin; feet flat, neutral spine; knee in toward midline, pause, relax' },
  { name: 'Hip abduction with posterior glide', cats: ['Joint mobilization', 'Abduction'], equip: B, dose: '1×15', cues: 'Band at upper thigh, kneeling, face away from anchor; shift weight to opposite side and back' },
  { name: 'Modified side plank + clam', variantOf: 'Clamshell', cats: ['Abduction', 'External rotation', 'Core / pelvic stability'], equip: B, dose: '2×10', cues: 'Band above knees, elbow under shoulder; lift top knee, feet together, pelvis still' },
  { name: 'Glute bridge with ball squeeze', variantOf: 'Glute bridge', cats: ['Extension', 'Adduction'], perSide: false, dose: '2×10', cues: 'Ball between knees; squeeze glutes + abs + ball on the way up, hold a few s at top' },
  { name: 'Suitcase march', cats: ['Core / pelvic stability'], equip: ['Kettlebell'], dose: '2×8 each side', cues: 'Kettlebell in one hand, trunk upright, resist the lateral pull; in place' },
];

type SeedRow = [exercise: string, load: string, sets: string, dose: string, feel: HipFeel, notes?: string];

/** Hip Gym Tracker sessions 1–2. Hip feel: 5 Very good, 4 Good, 3 Neutral. */
const SESSIONS: Array<{ date: string; rows: SeedRow[] }> = [
  {
    date: '2026-11-23',
    rows: [
      ['Elevated side plank – top leg on bench (Copenhagen)', 'BW', '2', '45 s /side', 4, 'On ankle (long lever)'],
      ['Elevated side plank – bottom leg on bench', 'BW', '2', '45 s /side', 4, 'On ankle (long lever)'],
      ['Single-leg box sit-to-stand', '16', '3', '10 /side', 4, 'Block above knee height'],
      ['Bulgarian split squat → high lunge twist', '16', '3', '10 /side', 5, 'Rotate up into deep high lunge on box'],
      ['Side-elevated deadlift — leg abducted on block', '16', '3', '10 /side', 4],
      ['Toes-elevated deadlift', '24', '3', '10', 4, 'Assumed both feet down'],
      ['Single-leg RDL + roller squeeze + hip CARs', 'BW', '–', '–', 4, 'Roller between inner knee and wall; CARs on the other hip'],
    ],
  },
  {
    date: '2026-11-26',
    rows: [
      ['Banded side walk', 'Band', '2–3', '–', 4],
      ['Banded march', 'Band', '2–3', '–', 4],
      ['Yoga ball isometric – hip flexion', 'BW', '2–3', '30 s hold', 4, 'After banded warm-up'],
      ['Yoga ball isometric – adduction (to the lateral side)', 'BW', '2–3', '30 s hold', 4, 'After banded warm-up'],
      ['Single-leg bridge on block', 'BW', '2–3', '–', 4],
      ['Lunge to march', '16–18', '2–3', '–', 4],
      ['Side squat', '18', '2–3', '–', 3, 'A bit awkward – limited by mobility'],
      ['Single-leg RDL + roller squeeze + hip CARs', 'BW', '2–3', '–', 4, 'Roller between inner knee and wall'],
      ['Toes-elevated deadlift', '18', '2–3', '–', 4],
      ['Side-elevated deadlift — leg straight on block', '18', '2–3', '–', 4],
      ['Abs – yoga ball pass hands ↔ legs', 'BW', '2–3', '–', 4],
    ],
  },
];

export const PHYSIO_ROUTINE_NAME = 'Physio pre-workout routine';

/** Seeds an empty database, then applies data migrations. Safe to call on every start. */
export async function ensureSeeded(db: HipDB): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    if ((await db.exercises.count()) === 0) await seedBase(db);
    await migrateData(db);
  });
}

async function seedBase(db: HipDB): Promise<void> {

    const catIds = new Map<string, number>();
    for (const name of CATEGORIES) catIds.set(name, (await db.categories.add({ name })) as number);
    const eqIds = new Map<string, number>();
    for (const [name, location] of EQUIPMENT) eqIds.set(name, (await db.equipment.add({ name, location })) as number);

    const exIds = new Map<string, number>();
    const exByName = new Map<string, Exercise>();
    for (const s of [...LIBRARY, ...GYM, ...PHYSIO]) {
      const parent = s.variantOf ? exByName.get(s.variantOf) : undefined;
      if (s.variantOf && !parent) throw new Error(`Seed: unknown parent ${s.variantOf}`);
      const ex: Exercise = {
        name: s.name,
        variantOf: parent?.id,
        categoryIds: s.cats ? s.cats.map((c) => catIds.get(c)!) : [...(parent?.categoryIds ?? [])],
        equipmentIds: (s.equip ?? []).map((e) => eqIds.get(e)!),
        perSide: s.perSide ?? parent?.perSide ?? true,
        watchTags: s.tags ?? parent?.watchTags ?? [],
        cues: s.cues,
      };
      ex.id = (await db.exercises.add(ex)) as number;
      exIds.set(s.name, ex.id);
      exByName.set(s.name, ex);
    }

    await db.routines.add({
      name: PHYSIO_ROUTINE_NAME,
      sessionType: 'physio',
      items: PHYSIO.map((p) => ({ exerciseId: exIds.get(p.name)!, dose: p.dose, cues: p.cues })),
    });

    await db.runSteps.bulkAdd(buildRunProgram());

    for (const s of SESSIONS) {
      const sessionId = (await db.sessions.add({ date: s.date, types: ['gym'] })) as number;
      const entries: Entry[] = s.rows.map(([name, load, sets, dose, feel, notes], i) => {
        const exerciseId = exIds.get(name);
        if (!exerciseId) throw new Error(`Seed: unknown exercise ${name}`);
        const d = parseDose(dose);
        const { perSide: dosePerSide, ...doseFields } = d;
        return {
          sessionId,
          exerciseId,
          order: i,
          load: parseLoad(load),
          sets: { ...parseRange(sets), raw: sets },
          dose: doseFields,
          perSide: dosePerSide || exByName.get(name)!.perSide,
          hipFeel: feel,
          notes,
        };
      });
      await db.entries.bulkAdd(entries);
    }
}

export const MORNING_ROUTINE_NAME = 'Morning foot routine';

/** New exercises the morning routine needs (the rest already exist in the library). */
const MORNING_NEW: ExSeed[] = [
  { name: 'Banded toe yoga', variantOf: 'Big toe extension', cats: ['Foot'], equip: B, cues: 'Alternate lifting the big toe and the other toes' },
  { name: 'Hip hike — feet on wall', cats: ['Core / pelvic stability', 'Abduction'], perSide: false, cues: 'Lying with feet on wall; alternate hiking one side of the pelvis up while the other drops' },
];

/** Order as Augustin does it, mapped to library names. */
const MORNING_ITEMS = [
  'Flexed toe dorsiflexion',
  'Wall-leaning peroneal isometrics', // "side peroneal stand"
  'Calf raises — with heel squeeze', // "calf raise with ball"
  'Towel toe crunches', // "towel scrunch"
  'Banded toe yoga',
  'Big toe press', // "big toe press down"
  'Hip hike — feet on wall', // "feet on wall hip up and down"
];

export const PLYO_ROUTINE_NAME = 'Plyo 1';

/** McGill sport med clinic "plyo 1" sheet (Dec 2026), plus skater jumps (Augustin). */
const PLYO: Array<ExSeed & { dose: string }> = [
  { name: 'Single-leg drop jump', cats: ['Plyometrics'], equip: ['Box / block'], dose: '3×6', cues: 'One leg on a step, bend knee slightly, drop to the ground; land with knee slightly bent' },
  { name: 'Jump to box', cats: ['Plyometrics'], equip: ['Box / block'], perSide: false, dose: '3×6', cues: 'Feet shoulder width, slight countermovement, arms assist; land on box, step down. Start 15 cm, raise over time' },
  { name: 'Side-to-side single-leg hop', cats: ['Plyometrics', 'Abduction'], dose: '3×8', cues: 'On one leg, bounce side to side; knee, hip and torso stable' },
  { name: 'Single-leg hops', cats: ['Plyometrics'], dose: '3×8', cues: 'On one leg, bounce in place; knee, hip and torso stable' },
  { name: 'Skater jump', cats: ['Plyometrics', 'Abduction'], dose: '', cues: 'Hop sideways from one leg to the other, alternating legs' },
];

/**
 * Idempotent data changes for databases seeded by an earlier version.
 * Each step checks before writing, so it can run on every start.
 */
async function migrateData(db: HipDB): Promise<void> {
  // v1 routines had no sessionType: they were all the physio routine.
  await db.routines.toCollection().modify((r) => {
    if (!r.sessionType) r.sessionType = 'physio';
  });

  // Routine items get default sets/reps parsed from the prescribed dose.
  await db.routines.toCollection().modify((r) => {
    r.items = r.items.map((it) => (it.sets === undefined && it.reps === undefined ? { ...it, ...splitDose(it.dose) } : it));
  });

  // v1 routine logs stored only skipped ids; convert to explicit per-item state.
  const routinesById = new Map((await db.routines.toArray()).map((r) => [r.id!, r]));
  await db.routineLogs.toCollection().modify((l) => {
    if (l.items) return;
    const r = routinesById.get(l.routineId);
    l.items = (r?.items ?? []).map((it) => ({ exerciseId: it.exerciseId, done: !(l.skipped ?? []).includes(it.exerciseId), sets: it.sets, reps: it.reps }));
    delete l.skipped;
  });

  // Renamed at Augustin's request (2026-11-28).
  const renames: Array<[from: string, to: string]> = [['Loaded big toe extension — with dorsiflexion', 'Flexed toe dorsiflexion']];
  for (const [from, to] of renames) {
    const old = await db.exercises.where('name').equals(from).first();
    if (old && !(await db.exercises.where('name').equals(to).first())) await db.exercises.update(old.id!, { name: to });
  }

  // Morning foot routine (added 2026-11-28).
  if (!(await db.routines.where('name').equals(MORNING_ROUTINE_NAME).first())) {
    const cats = new Map((await db.categories.toArray()).map((c) => [c.name, c.id!]));
    const equip = new Map((await db.equipment.toArray()).map((e) => [e.name, e.id!]));
    const byName = async (name: string) => db.exercises.where('name').equals(name).first();
    for (const s of MORNING_NEW) {
      if (await byName(s.name)) continue;
      const parent = s.variantOf ? await byName(s.variantOf) : undefined;
      await db.exercises.add({
        name: s.name,
        variantOf: parent?.id,
        categoryIds: (s.cats ?? []).map((c) => cats.get(c)).filter((x): x is number => x !== undefined),
        equipmentIds: (s.equip ?? []).map((e) => equip.get(e)).filter((x): x is number => x !== undefined),
        perSide: s.perSide ?? parent?.perSide ?? true,
        watchTags: s.tags ?? [],
        cues: s.cues,
      });
    }
    const items = [];
    for (const name of MORNING_ITEMS) {
      const ex = await byName(name);
      if (ex) items.push({ exerciseId: ex.id!, dose: '', cues: ex.cues });
    }
    await db.routines.add({ name: MORNING_ROUTINE_NAME, sessionType: 'morning', items });
  }

  // Plyo section (added 2026-12-18): category, exercises and routine.
  if (!(await db.routines.where('name').equals(PLYO_ROUTINE_NAME).first())) {
    if (!(await db.categories.where('name').equals('Plyometrics').first())) await db.categories.add({ name: 'Plyometrics' });
    const cats = new Map((await db.categories.toArray()).map((c) => [c.name, c.id!]));
    const equip = new Map((await db.equipment.toArray()).map((e) => [e.name, e.id!]));
    const items: RoutineItem[] = [];
    for (const s of PLYO) {
      let ex = await db.exercises.where('name').equals(s.name).first();
      if (!ex) {
        ex = {
          name: s.name,
          categoryIds: (s.cats ?? []).map((c) => cats.get(c)).filter((x): x is number => x !== undefined),
          equipmentIds: (s.equip ?? []).map((e) => equip.get(e)).filter((x): x is number => x !== undefined),
          perSide: s.perSide ?? true,
          watchTags: s.tags ?? [],
          cues: s.cues,
        };
        ex.id = (await db.exercises.add(ex)) as number;
      }
      items.push({ exerciseId: ex.id!, dose: s.dose, cues: s.cues, ...splitDose(s.dose) });
    }
    await db.routines.add({ name: PLYO_ROUTINE_NAME, sessionType: 'plyo', items });
  }

  // 2026-12-14: loads typed in lb ("10pds", "40 lb") were stored as kg, and band
  // words without "band" ("heavy") as bodyweight. Re-parse from the raw text.
  // Only upgrades kg → lb and bw → band, so it is idempotent and never touches other data.
  await db.entries.toCollection().modify((e) => {
    const parsed = parseLoad(e.load.raw ?? '');
    if ((e.load.kind === 'kg' && parsed.kind === 'lb') || (e.load.kind === 'bw' && parsed.kind === 'band')) e.load = parsed;
  });
}

/** "2×8 each side" → {sets: "2", reps: "8 each side"}; "1 × 1 min" → {sets: "1", reps: "1 min"}. */
export function splitDose(dose: string): Pick<RoutineItem, 'sets' | 'reps'> {
  const m = dose.trim().match(/^(\d+(?:\s*[–-]\s*\d+)?)\s*[×x]\s*(.+)$/i);
  if (m) return { sets: m[1].replace(/\s/g, ''), reps: m[2].trim() };
  return dose.trim() ? { reps: dose.trim() } : {};
}
