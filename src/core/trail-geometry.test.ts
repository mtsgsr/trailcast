import { describe, expect, it } from 'vitest';
import { buildTrailGeometry, parseGestureSequence } from './trail-geometry';

describe('parseGestureSequence', () => {
  it('normalizes raw sequences and arrow notation into UDLR letters', () => {
    expect(parseGestureSequence('↓ →')).toBe('DR');
    expect(parseGestureSequence('↑ ↓')).toBe('UD');
    expect(parseGestureSequence('←')).toBe('L');
    expect(parseGestureSequence('DR')).toBe('DR');
  });

  it('returns null for non-gesture badges and empty inputs', () => {
    expect(parseGestureSequence('Paused')).toBeNull();
    expect(parseGestureSequence('Pinned')).toBeNull();
    expect(parseGestureSequence('×')).toBeNull();
    expect(parseGestureSequence('')).toBeNull();
  });
});

describe('buildTrailGeometry', () => {
  it('returns null for empty or invalid sequences', () => {
    expect(buildTrailGeometry('')).toBeNull();
    expect(buildTrailGeometry('X')).toBeNull();
  });

  it('builds a straight centered path for single-direction gestures', () => {
    const geom = buildTrailGeometry('L');
    expect(geom).not.toBeNull();
    expect(geom!.start.x).toBeGreaterThan(geom!.end.x);
    expect(geom!.start.y).toBe(14);
    expect(geom!.end.y).toBe(14);
    expect(geom!.pathData).toContain('M ');
    expect(geom!.arrowData).toContain('L ');
  });

  it('offsets return legs into a hairpin U-turn for 180-degree reversals', () => {
    const ud = buildTrailGeometry('UD');
    expect(ud).not.toBeNull();
    expect(ud!.start.x).not.toBe(ud!.end.x);
    expect(ud!.pathData).toContain(' Q ');

    const rl = buildTrailGeometry('RL');
    expect(rl).not.toBeNull();
    expect(rl!.start.y).not.toBe(rl!.end.y);
    expect(rl!.pathData).toContain(' Q ');
  });

  it('normalizes multi-segment strokes inside the 28x28 viewBox', () => {
    for (const seq of ['DR', 'RU', 'DRUL']) {
      const geom = buildTrailGeometry(seq);
      expect(geom).not.toBeNull();
      expect(geom!.start.x).toBeGreaterThanOrEqual(4);
      expect(geom!.start.x).toBeLessThanOrEqual(24);
      expect(geom!.end.y).toBeGreaterThanOrEqual(4);
      expect(geom!.end.y).toBeLessThanOrEqual(24);
    }

    const dr = buildTrailGeometry('DR');
    expect(dr).not.toBeNull();
    expect(dr!.beforeEnd.x).toBeLessThan(dr!.end.x);
    expect(dr!.beforeEnd.y).toBe(dr!.end.y);
  });
});
