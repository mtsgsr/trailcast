import { isInjectableTab } from './domain-matcher';

export interface InjectableTabCandidate {
  id?: number;
  url?: string;
  discarded?: boolean;
}

export interface TabChangeInfo {
  status?: string;
  discarded?: boolean;
}

export interface TabInjectorDeps {
  queryTabs: () => Promise<InjectableTabCandidate[]>;
  getTab: (tabId: number) => Promise<InjectableTabCandidate | undefined>;
  pingTab: (tabId: number) => Promise<boolean>;
  executeScript: (tabId: number) => Promise<void>;
}

export interface TabInjector {
  ensureTabInjected: (
    tab: InjectableTabCandidate,
    options?: { force?: boolean },
  ) => Promise<boolean>;
  injectOpenTabs: (options?: { force?: boolean }) => Promise<void>;
  handleTabActivated: (tabId: number) => Promise<boolean>;
  handleTabUpdated: (
    tabId: number,
    changeInfo: TabChangeInfo,
    tab: InjectableTabCandidate,
  ) => Promise<boolean>;
}

/**
 * Coordinates fallback content-script injection for tabs whose declarative
 * lifecycle was skipped (e.g., session-restored or discarded background tabs).
 */
export function createTabInjector({
  queryTabs,
  getTab,
  pingTab,
  executeScript,
}: TabInjectorDeps): TabInjector {
  const inFlightTabIds = new Set<number>();

  const ensureTabInjected = async (
    tab: InjectableTabCandidate,
    options: { force?: boolean } = {},
  ): Promise<boolean> => {
    if (!isInjectableTab(tab)) return false;

    const tabId = tab.id;
    if (inFlightTabIds.has(tabId)) return false;

    inFlightTabIds.add(tabId);
    try {
      if (!options.force) {
        let alreadyInjected = false;
        try {
          alreadyInjected = await pingTab(tabId);
        } catch {
          alreadyInjected = false;
        }
        if (alreadyInjected) return false;
      }

      await executeScript(tabId);
      return true;
    } catch {
      return false;
    } finally {
      inFlightTabIds.delete(tabId);
    }
  };

  return {
    ensureTabInjected,

    async injectOpenTabs(options: { force?: boolean } = {}): Promise<void> {
      const tabs = await queryTabs();
      await Promise.allSettled(tabs.map((tab) => ensureTabInjected(tab, options)));
    },

    async handleTabActivated(tabId: number): Promise<boolean> {
      try {
        const tab = await getTab(tabId);
        if (!tab) return false;
        return await ensureTabInjected(tab);
      } catch {
        return false;
      }
    },

    async handleTabUpdated(
      _tabId: number,
      changeInfo: TabChangeInfo,
      tab: InjectableTabCandidate,
    ): Promise<boolean> {
      if (changeInfo.status !== 'complete' && changeInfo.discarded !== false) {
        return false;
      }
      return ensureTabInjected(tab);
    },
  };
}
