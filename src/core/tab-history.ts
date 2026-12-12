/**
 * Tracks recently activated tabs per browser window in most-recently-used order
 * so "Switch to Last Active Tab" jumps back and forth like Alt+Tab.
 */
export function createTabHistory(maxPerWindow = 20): {
  recordActivated: (windowId: number, tabId: number) => void;
  recordRemoved: (tabId: number) => void;
  getPreviousTabId: (windowId: number, currentTabId: number) => number | null;
} {
  const mruByWindow = new Map<number, number[]>();

  return {
    recordActivated(windowId: number, tabId: number): void {
      const existing = mruByWindow.get(windowId) ?? [];
      const filtered = existing.filter((id) => id !== tabId);
      filtered.push(tabId);
      if (filtered.length > maxPerWindow) {
        filtered.splice(0, filtered.length - maxPerWindow);
      }
      mruByWindow.set(windowId, filtered);
    },

    recordRemoved(tabId: number): void {
      for (const [windowId, list] of mruByWindow.entries()) {
        if (list.includes(tabId)) {
          mruByWindow.set(
            windowId,
            list.filter((id) => id !== tabId),
          );
        }
      }
    },

    getPreviousTabId(windowId: number, currentTabId: number): number | null {
      const list = mruByWindow.get(windowId);
      if (!list) return null;

      for (let i = list.length - 1; i >= 0; i--) {
        const candidate = list[i];
        if (candidate !== undefined && candidate !== currentTabId) {
          return candidate;
        }
      }
      return null;
    },
  };
}
