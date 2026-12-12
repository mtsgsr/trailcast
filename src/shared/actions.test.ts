import { describe, expect, it } from 'vitest';
import { getBoundShortcuts } from './actions';
import { DEFAULT_BINDINGS, DEFAULT_LINK_BINDINGS } from './defaults';

describe('getBoundShortcuts', () => {
  it('returns standard bindings followed by link overrides with formatted arrows', () => {
    const shortcuts = getBoundShortcuts(DEFAULT_BINDINGS, DEFAULT_LINK_BINDINGS);

    expect(shortcuts).toHaveLength(18);
    expect(shortcuts.slice(0, 15).every((item) => !item.isLink)).toBe(true);
    expect(shortcuts.slice(15).every((item) => item.isLink)).toBe(true);

    expect(shortcuts.find((item) => item.id === 'copyUrl')).toMatchObject({
      sequence: 'UD',
      arrows: '↑ ↓',
      isLink: false,
    });
    expect(shortcuts.find((item) => item.id === 'copyLinkUrl')).toMatchObject({
      sequence: 'UD',
      arrows: '↑ ↓',
      isLink: true,
    });
  });
});
