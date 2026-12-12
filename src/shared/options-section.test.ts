import { describe, expect, it } from 'vitest';
import { parseOptionsSectionHash } from './options-section';

describe('parseOptionsSectionHash', () => {
  it('parses known section hashes with or without leading #', () => {
    expect(parseOptionsSectionHash('#gestures')).toBe('gestures');
    expect(parseOptionsSectionHash('#appearance')).toBe('appearance');
    expect(parseOptionsSectionHash('#behavior')).toBe('behavior');
    expect(parseOptionsSectionHash('behavior')).toBe('behavior');
    expect(parseOptionsSectionHash('#excluded')).toBe('excluded');
    expect(parseOptionsSectionHash('#backup')).toBe('backup');
  });

  it('falls back to gestures for empty or unknown hashes', () => {
    expect(parseOptionsSectionHash('')).toBe('gestures');
    expect(parseOptionsSectionHash('#unknown')).toBe('gestures');
  });
});
