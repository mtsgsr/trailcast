import { describe, expect, it } from 'vitest';
import { getBoundShortcuts, getPreviewShortcuts } from './actions';
import { DEFAULT_BINDINGS, DEFAULT_LINK_BINDINGS } from './defaults';

describe('getBoundShortcuts', () => {
  it('returns standard bindings followed by link overrides with formatted arrows', () => {
    const shortcuts = getBoundShortcuts(DEFAULT_BINDINGS, DEFAULT_LINK_BINDINGS);

    expect(shortcuts).toHaveLength(26);
    expect(shortcuts.slice(0, 23).every((item) => !item.isLink)).toBe(true);
    expect(shortcuts.slice(23).every((item) => item.isLink)).toBe(true);

    expect(shortcuts.find((item) => item.id === 'hardReload')).toMatchObject({
      sequence: 'RDL',
      arrows: '→ ↓ ←',
      isLink: false,
    });
    expect(shortcuts.find((item) => item.id === 'lastActiveTab')).toMatchObject({
      sequence: 'LR',
      arrows: '← →',
      isLink: false,
    });
    expect(shortcuts.find((item) => item.id === 'newPrivateWindow')).toMatchObject({
      sequence: 'RUL',
      arrows: '→ ↑ ←',
      isLink: false,
    });
    expect(shortcuts.find((item) => item.id === 'goToRoot')).toMatchObject({
      sequence: 'LD',
      arrows: '← ↓',
      isLink: false,
    });
    expect(shortcuts.find((item) => item.id === 'goUpPath')).toMatchObject({
      sequence: 'LDU',
      arrows: '← ↓ ↑',
      isLink: false,
    });
    expect(shortcuts.find((item) => item.id === 'pinTab')).toMatchObject({
      sequence: 'DUL',
      arrows: '↓ ↑ ←',
      isLink: false,
    });
    expect(shortcuts.find((item) => item.id === 'toggleFullscreen')).toMatchObject({
      sequence: 'URD',
      arrows: '↑ → ↓',
      isLink: false,
    });
    expect(shortcuts.find((item) => item.id === 'detachTab')).toMatchObject({
      sequence: 'RUD',
      arrows: '→ ↑ ↓',
      isLink: false,
    });
    expect(shortcuts.find((item) => item.id === 'copyMarkdownLink')).toMatchObject({
      sequence: 'UDU',
      arrows: '↑ ↓ ↑',
      isLink: false,
    });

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

  it('prioritizes everyday gestures for collapsed preview and fills remaining slots from other bindings', () => {
    const shortcuts = getBoundShortcuts(DEFAULT_BINDINGS, DEFAULT_LINK_BINDINGS);
    expect(getPreviewShortcuts(shortcuts).map((item) => item.id)).toEqual([
      'historyBack',
      'closeTab',
      'newTab',
      'reopenClosedTab',
    ]);

    const { DR: _removedCloseTab, ...withoutCloseTab } = DEFAULT_BINDINGS;
    const partialShortcuts = getBoundShortcuts(withoutCloseTab, DEFAULT_LINK_BINDINGS);
    expect(getPreviewShortcuts(partialShortcuts).map((item) => item.id)).toEqual([
      'historyBack',
      'newTab',
      'reopenClosedTab',
      'historyForward',
    ]);
  });
});
