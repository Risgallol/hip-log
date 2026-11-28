import { describe, expect, it } from 'vitest';
import { mid, parseDose, parseLoad, parseRange } from '../lib/parse';

describe('parseRange', () => {
  it('handles single values, en-dash ranges and blanks', () => {
    expect(parseRange('3')).toEqual({ min: 3, max: 3 });
    expect(parseRange('2–3')).toEqual({ min: 2, max: 3 });
    expect(parseRange('8-12')).toEqual({ min: 8, max: 12 });
    expect(parseRange('–')).toEqual({});
    expect(parseRange('')).toEqual({});
  });
});

describe('parseLoad', () => {
  it('classifies kg, bodyweight and band', () => {
    expect(parseLoad('16–18')).toEqual({ kind: 'kg', min: 16, max: 18, raw: '16–18' });
    expect(parseLoad('24')).toMatchObject({ kind: 'kg', min: 24, max: 24 });
    expect(parseLoad('BW')).toEqual({ kind: 'bw', raw: 'BW' });
    expect(parseLoad('Band (red)')).toEqual({ kind: 'band', band: 'red', raw: 'Band (red)' });
    expect(parseLoad('Band')).toEqual({ kind: 'band', band: undefined, raw: 'Band' });
  });
});

describe('parseDose', () => {
  it('parses reps, holds and per-side', () => {
    expect(parseDose('10 /side')).toMatchObject({ min: 10, max: 10, perSide: true });
    expect(parseDose('45 s /side')).toMatchObject({ holdS: 45, perSide: true });
    expect(parseDose('30 s hold')).toMatchObject({ holdS: 30, perSide: false });
    expect(parseDose('1 min')).toMatchObject({ holdS: 60 });
    expect(parseDose('–')).toMatchObject({ perSide: false });
    expect(parseDose('–').min).toBeUndefined();
  });
  it('midpoints', () => {
    expect(mid({ min: 2, max: 3 })).toBe(2.5);
    expect(mid({})).toBeUndefined();
  });
});
