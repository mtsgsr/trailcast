import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import {
  GestureRecognizer,
  hasBoundGesturePrefix,
  resolveGestureAction,
} from './gesture-engine';

describe('GestureRecognizer', () => {
  it('stays inactive below activationDistance', () => {
    const recognizer = new GestureRecognizer({
      activationDistance: 12,
      minSegmentDistance: 24,
    });

    recognizer.start(100, 100);
    recognizer.move(105, 105);

    expect(recognizer.isActivated()).toBe(false);
    expect(recognizer.getSequence()).toBe('');
  });

  it('recognizes each single cardinal direction after exceeding minSegmentDistance', () => {
    const cases: Array<{ dx: number; dy: number; expected: string }> = [
      { dx: 0, dy: -40, expected: 'U' },
      { dx: 0, dy: 40, expected: 'D' },
      { dx: -40, dy: 0, expected: 'L' },
      { dx: 40, dy: 0, expected: 'R' },
    ];

    for (const testCase of cases) {
      const recognizer = new GestureRecognizer({
        activationDistance: 12,
        minSegmentDistance: 24,
      });
      recognizer.start(200, 200);
      recognizer.move(200 + testCase.dx, 200 + testCase.dy);

      expect(recognizer.isActivated()).toBe(true);
      expect(recognizer.getSequence()).toBe(testCase.expected);
    }
  });

  it('deduplicates consecutive identical directions', () => {
    const recognizer = new GestureRecognizer({
      activationDistance: 12,
      minSegmentDistance: 24,
    });

    recognizer.start(100, 100);
    recognizer.move(135, 100);
    recognizer.move(175, 100);
    recognizer.move(220, 102);

    expect(recognizer.getSequence()).toBe('R');
  });

  it('recognizes multi-segment gestures like DR, DL, UD, DU, UL, UR, RD', () => {
    const recognizer = new GestureRecognizer({
      activationDistance: 12,
      minSegmentDistance: 24,
    });

    // Down then Right -> DR
    recognizer.start(100, 100);
    recognizer.move(100, 150);
    recognizer.move(150, 150);
    expect(recognizer.getSequence()).toBe('DR');

    // Reset and trace Right then Down -> RD
    recognizer.reset();
    recognizer.start(100, 100);
    recognizer.move(150, 100);
    recognizer.move(150, 150);
    expect(recognizer.getSequence()).toBe('RD');
  });

  it('ignores minor perpendicular jitter below minSegmentDistance', () => {
    const recognizer = new GestureRecognizer({
      activationDistance: 12,
      minSegmentDistance: 24,
    });

    recognizer.start(100, 100);
    recognizer.move(100, 140); // D
    recognizer.move(108, 155); // slight right drift (< 24px), still moving down overall
    recognizer.move(105, 180); // continues down

    expect(recognizer.getSequence()).toBe('D');
  });

  it('filters near-diagonal hand wobble before switching direction', () => {
    const recognizer = new GestureRecognizer({
      activationDistance: 12,
      minSegmentDistance: 24,
    });

    recognizer.start(100, 100);
    recognizer.move(60, 100); // L (anchor at 60, 100)
    recognizer.move(42, 119); // dx = -18, dy = +19 (near-45deg diagonal wobble, ratio < 1.4x)
    recognizer.move(10, 119); // continues left

    expect(recognizer.getSequence()).toBe('L');
  });

  it('caps maximum sequence length at 8 directions and marks overflow on the 9th direction', () => {
    const recognizer = new GestureRecognizer({
      activationDistance: 10,
      minSegmentDistance: 20,
    });

    recognizer.start(100, 100);
    let x = 100;
    let y = 100;
    for (let i = 0; i < 8; i++) {
      x += i % 2 === 0 ? 30 : 0;
      y += i % 2 === 1 ? 30 : 0;
      recognizer.move(x, y);
    }

    expect(recognizer.isOverflowed()).toBe(false);
    expect(recognizer.getSequence()).toHaveLength(8);

    // 9th direction triggers overflow once and clears sequence so no partial action fires
    expect(recognizer.move(x + 30, y)).toBe(true);
    expect(recognizer.isOverflowed()).toBe(true);
    expect(recognizer.getSequence()).toBe('');

    // 10th direction stays invalid without re-triggering
    expect(recognizer.move(x + 30, y + 30)).toBe(false);

    recognizer.reset();
    expect(recognizer.isOverflowed()).toBe(false);
  });

  it('clears state cleanly on reset', () => {
    const recognizer = new GestureRecognizer();
    recognizer.start(100, 100);
    recognizer.move(150, 100);
    expect(recognizer.getSequence()).toBe('R');

    recognizer.reset();
    expect(recognizer.isActivated()).toBe(false);
    expect(recognizer.getSequence()).toBe('');
  });
});

describe('resolveGestureAction', () => {
  it('prefers linkBindings when gesture starts over a link', () => {
    expect(resolveGestureAction('RU', DEFAULT_SETTINGS, true)).toBe('openLinkInBackground');
    expect(resolveGestureAction('DU', DEFAULT_SETTINGS, true)).toBe('openLinkInForeground');
    expect(resolveGestureAction('UD', DEFAULT_SETTINGS, true)).toBe('copyLinkUrl');
  });

  it('falls back to standard bindings over a link when no link override exists', () => {
    expect(resolveGestureAction('DR', DEFAULT_SETTINGS, true)).toBe('closeTab');
    expect(resolveGestureAction('RD', DEFAULT_SETTINGS, true)).toBe('reloadTab');
    expect(resolveGestureAction('D', DEFAULT_SETTINGS, true)).toBe('scrollBottom');
  });

  it('uses standard bindings when not over a link', () => {
    expect(resolveGestureAction('LU', DEFAULT_SETTINGS, false)).toBe('reopenClosedTab');
    expect(resolveGestureAction('RU', DEFAULT_SETTINGS, false)).toBe('newTab');
    expect(resolveGestureAction('RD', DEFAULT_SETTINGS, false)).toBe('reloadTab');
    expect(resolveGestureAction('RDL', DEFAULT_SETTINGS, false)).toBe('hardReload');
    expect(resolveGestureAction('D', DEFAULT_SETTINGS, false)).toBe('scrollBottom');
    expect(resolveGestureAction('U', DEFAULT_SETTINGS, false)).toBe('scrollTop');
    expect(resolveGestureAction('DL', DEFAULT_SETTINGS, false)).toBe('closeWindow');
    expect(resolveGestureAction('LR', DEFAULT_SETTINGS, false)).toBe('lastActiveTab');
    expect(resolveGestureAction('RUL', DEFAULT_SETTINGS, false)).toBe('newPrivateWindow');
    expect(resolveGestureAction('RUD', DEFAULT_SETTINGS, false)).toBe('detachTab');
    expect(resolveGestureAction('RL', DEFAULT_SETTINGS, false)).toBe('muteTab');
    expect(resolveGestureAction('UD', DEFAULT_SETTINGS, false)).toBe('copyUrl');
    expect(resolveGestureAction('UDU', DEFAULT_SETTINGS, false)).toBe('copyMarkdownLink');
    expect(resolveGestureAction('LD', DEFAULT_SETTINGS, false)).toBe('goToRoot');
    expect(resolveGestureAction('LDU', DEFAULT_SETTINGS, false)).toBe('goUpPath');
    expect(resolveGestureAction('DUL', DEFAULT_SETTINGS, false)).toBe('pinTab');
    expect(resolveGestureAction('URD', DEFAULT_SETTINGS, false)).toBe('toggleFullscreen');
  });

  it('returns null for unassigned or empty sequences', () => {
    expect(resolveGestureAction('', DEFAULT_SETTINGS, false)).toBeNull();
    expect(resolveGestureAction('LUR', DEFAULT_SETTINGS, false)).toBeNull();
    expect(resolveGestureAction('LRUD', DEFAULT_SETTINGS, false)).toBeNull();
  });
});

describe('hasBoundGesturePrefix', () => {
  const subset = {
    bindings: { RUL: 'newPrivateWindow' as const },
    linkBindings: { RU: 'openLinkInBackground' as const },
  };

  it('returns true for exact bindings and strict prefixes, respecting link context', () => {
    expect(hasBoundGesturePrefix('R', subset, false)).toBe(true);
    expect(hasBoundGesturePrefix('RU', subset, false)).toBe(true);
    expect(hasBoundGesturePrefix('RUL', subset, false)).toBe(true);

    expect(
      hasBoundGesturePrefix('R', { bindings: {}, linkBindings: subset.linkBindings }, false),
    ).toBe(false);
    expect(
      hasBoundGesturePrefix('R', { bindings: {}, linkBindings: subset.linkBindings }, true),
    ).toBe(true);
  });

  it('returns false for empty or dead-end sequences', () => {
    expect(hasBoundGesturePrefix('', subset, true)).toBe(false);
    expect(hasBoundGesturePrefix('D', subset, true)).toBe(false);
    expect(hasBoundGesturePrefix('RULE', subset, true)).toBe(false);
  });
});
