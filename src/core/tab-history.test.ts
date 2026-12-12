import { describe, expect, it } from 'vitest';
import { createTabHistory } from './tab-history';

describe('createTabHistory', () => {
  it('returns the most recent previously active tab in the same window', () => {
    const history = createTabHistory();

    history.recordActivated(1, 10);
    expect(history.getPreviousTabId(1, 10)).toBeNull();

    history.recordActivated(1, 20);
    history.recordActivated(1, 30);
    expect(history.getPreviousTabId(1, 30)).toBe(20);

    history.recordActivated(1, 20);
    expect(history.getPreviousTabId(1, 20)).toBe(30);
  });

  it('falls back to earlier surviving tabs when the previous tab is removed', () => {
    const history = createTabHistory();

    history.recordActivated(1, 10);
    history.recordActivated(1, 20);
    history.recordActivated(1, 30);
    history.recordRemoved(20);

    expect(history.getPreviousTabId(1, 30)).toBe(10);
  });

  it('tracks MRU tab history independently per window', () => {
    const history = createTabHistory();

    history.recordActivated(1, 10);
    history.recordActivated(1, 20);
    history.recordActivated(2, 100);
    history.recordActivated(2, 200);

    expect(history.getPreviousTabId(1, 20)).toBe(10);
    expect(history.getPreviousTabId(2, 200)).toBe(100);
  });
});
