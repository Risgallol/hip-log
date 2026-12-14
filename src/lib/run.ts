import type { RunLog, RunProgramStep } from '../db/types';

/** Running Clinic Interval Program I, one line per workout. Edit here if the sheet differs. */
export function buildRunProgram(): RunProgramStep[] {
  const weeks: Array<Array<[reps: number, run: number, walk: number] | { continuous: number }>> = [
    [[3, 1, 1], [4, 1, 1], [5, 1, 1], [6, 1, 1], [7, 1, 1]],
    [[8, 1, 1], [9, 1, 1], [10, 1, 1], [11, 1, 1], [12, 1, 1]],
    [[13, 1, 1], [14, 1, 1], [15, 1, 1], [3, 2, 1], [4, 2, 1]],
    [[5, 2, 1], [6, 2, 1], [7, 2, 1], [8, 2, 1], [9, 2, 1]],
    [[10, 2, 1], [3, 3, 1], [4, 3, 1], [5, 3, 1], [6, 3, 1]],
    [[7, 3, 1], [8, 3, 1], [2, 4, 1], [3, 4, 1], [4, 4, 1]],
    [[5, 4, 1], [6, 4, 1], [1, 9, 1], [2, 9, 1], [3, 9, 1]],
    [[1, 14, 1], [2, 14, 1], { continuous: 20 }, { continuous: 25 }, { continuous: 30 }],
  ];
  const steps: RunProgramStep[] = [];
  weeks.forEach((w, wi) =>
    w.forEach((x) => {
      const step = steps.length + 1;
      if (Array.isArray(x)) steps.push({ step, week: wi + 1, reps: x[0], runMin: x[1], walkMin: x[2] });
      else steps.push({ step, week: wi + 1, continuousMin: x.continuous });
    }),
  );
  return steps;
}

export function stepLabel(s: RunProgramStep): string {
  if (s.continuousMin) return `${s.continuousMin}′ continuous`;
  return `${s.reps}× (${s.runMin}′ R / ${s.walkMin}′ W)`;
}

/** Prescribed running time (minutes), excluding walk breaks and the 5-min walks. */
export function stepRunMin(s: RunProgramStep): number {
  return s.continuousMin ?? (s.reps ?? 0) * (s.runMin ?? 0);
}

/** Total time including the 5-min walk at start and end. */
export function stepTotalMin(s: RunProgramStep): number {
  const core = s.continuousMin ?? (s.reps ?? 0) * ((s.runMin ?? 0) + (s.walkMin ?? 0));
  return core + 10;
}

/**
 * Program rule: progress one workout per session; symptoms → go back one.
 * Not completed (stopped early, no symptoms) → repeat the same workout.
 * `logs` must be in chronological order.
 */
export function suggestNextStep(logs: RunLog[], totalSteps: number): number {
  const last = logs[logs.length - 1];
  if (!last) return 1;
  if (last.symptoms) return Math.max(1, last.step - 1);
  if (!last.completed) return last.step;
  return Math.min(totalSteps, last.step + 1);
}

/** Derived flag shown in history: compares a run to the previous one. */
export function progressionFlag(prev: RunLog | undefined, cur: RunLog): 'start' | 'progressed' | 'repeated' | 'went back' | 'skipped ahead' {
  if (!prev) return 'start';
  if (cur.step === prev.step) return 'repeated';
  if (cur.step < prev.step) return 'went back';
  if (cur.step === prev.step + 1) return 'progressed';
  return 'skipped ahead';
}
