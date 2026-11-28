import { describe, expect, it } from 'vitest';
import { buildRunProgram, progressionFlag, stepLabel, suggestNextStep } from '../lib/run';
import type { RunLog } from '../db/types';

const log = (step: number, completed = true, symptoms = false): RunLog => ({ sessionId: 1, step, completed, symptoms });

describe('run program', () => {
  const p = buildRunProgram();
  it('has 40 workouts, 5 per week', () => {
    expect(p).toHaveLength(40);
    for (let w = 1; w <= 8; w++) expect(p.filter((s) => s.week === w)).toHaveLength(5);
    expect(stepLabel(p[0])).toBe('3× (1′ R / 1′ W)');
    expect(stepLabel(p[39])).toBe('30′ continuous');
  });
  it('suggests the next workout', () => {
    expect(suggestNextStep([], 40)).toBe(1);
    expect(suggestNextStep([log(4)], 40)).toBe(5);
    expect(suggestNextStep([log(4, true, true)], 40)).toBe(3);
    expect(suggestNextStep([log(1, true, true)], 40)).toBe(1);
    expect(suggestNextStep([log(4, false)], 40)).toBe(4);
    expect(suggestNextStep([log(40)], 40)).toBe(40);
  });
  it('flags progression', () => {
    expect(progressionFlag(undefined, log(1))).toBe('start');
    expect(progressionFlag(log(3), log(3))).toBe('repeated');
    expect(progressionFlag(log(3), log(2))).toBe('went back');
    expect(progressionFlag(log(3), log(4))).toBe('progressed');
  });
});
