import { describe, expect, it, vi } from 'vitest';
import { createTabInjector, type InjectableTabCandidate } from './tab-injection';

function makeTab(overrides: Partial<InjectableTabCandidate> = {}): InjectableTabCandidate {
  return {
    id: 1,
    url: 'https://example.com/article',
    discarded: false,
    ...overrides,
  };
}

describe('createTabInjector', () => {
  it('injects into an inactive or restored tab on activation when ping fails', async () => {
    const tab = makeTab({ id: 10, url: 'https://news.ycombinator.com/' });
    const getTab = vi.fn().mockResolvedValue(tab);
    const pingTab = vi.fn().mockRejectedValue(new Error('Could not establish connection'));
    const executeScript = vi.fn().mockResolvedValue(undefined);

    const injector = createTabInjector({
      queryTabs: vi.fn(),
      getTab,
      pingTab,
      executeScript,
    });

    const injected = await injector.handleTabActivated(10);

    expect(injected).toBe(true);
    expect(getTab).toHaveBeenCalledWith(10);
    expect(pingTab).toHaveBeenCalledWith(10);
    expect(executeScript).toHaveBeenCalledWith(10);
  });

  it('skips injection on activation when content script is already responsive', async () => {
    const tab = makeTab({ id: 12, url: 'https://github.com/mtsgsr/trailcast' });
    const pingTab = vi.fn().mockResolvedValue(true);
    const executeScript = vi.fn().mockResolvedValue(undefined);

    const injector = createTabInjector({
      queryTabs: vi.fn(),
      getTab: vi.fn().mockResolvedValue(tab),
      pingTab,
      executeScript,
    });

    const injected = await injector.handleTabActivated(12);

    expect(injected).toBe(false);
    expect(pingTab).toHaveBeenCalledWith(12);
    expect(executeScript).not.toHaveBeenCalled();
  });

  it('injects when a sleeping or discarded tab wakes up, while ignoring loading state', async () => {
    const tab = makeTab({ id: 22, url: 'https://excalidraw.com/' });
    const pingTab = vi.fn().mockResolvedValue(false);
    const executeScript = vi.fn().mockResolvedValue(undefined);

    const injector = createTabInjector({
      queryTabs: vi.fn(),
      getTab: vi.fn(),
      pingTab,
      executeScript,
    });

    expect(await injector.handleTabUpdated(22, { status: 'loading' }, tab)).toBe(false);
    expect(executeScript).not.toHaveBeenCalled();

    expect(await injector.handleTabUpdated(22, { discarded: false }, tab)).toBe(true);
    expect(await injector.handleTabUpdated(22, { status: 'complete' }, tab)).toBe(true);
    expect(executeScript).toHaveBeenCalledTimes(2);
    expect(executeScript).toHaveBeenCalledWith(22);
  });

  it('skips discarded tabs and restricted browser URLs', async () => {
    const pingTab = vi.fn();
    const executeScript = vi.fn();
    const injector = createTabInjector({
      queryTabs: vi.fn(),
      getTab: vi.fn(),
      pingTab,
      executeScript,
    });

    expect(
      await injector.ensureTabInjected(makeTab({ id: 1, url: 'https://example.com', discarded: true })),
    ).toBe(false);
    expect(
      await injector.ensureTabInjected(makeTab({ id: 2, url: 'chrome://settings' })),
    ).toBe(false);
    expect(
      await injector.ensureTabInjected(makeTab({ id: 3, url: 'https://chromewebstore.google.com/' })),
    ).toBe(false);

    expect(pingTab).not.toHaveBeenCalled();
    expect(executeScript).not.toHaveBeenCalled();
  });

  it('deduplicates concurrent injection attempts for the same tab id', async () => {
    const tab = makeTab({ id: 35, url: 'https://docs.example.com/' });
    let resolveExecute!: () => void;
    const executePromise = new Promise<void>((resolve) => {
      resolveExecute = resolve;
    });

    const pingTab = vi.fn().mockResolvedValue(false);
    const executeScript = vi.fn().mockReturnValue(executePromise);

    const injector = createTabInjector({
      queryTabs: vi.fn(),
      getTab: vi.fn().mockResolvedValue(tab),
      pingTab,
      executeScript,
    });

    const first = injector.handleTabUpdated(35, { status: 'complete' }, tab);
    const second = injector.handleTabActivated(35);

    // Wait for ping microtask to kick off executeScript, then release it
    await vi.waitFor(() => expect(executeScript).toHaveBeenCalledTimes(1));
    resolveExecute();

    const [firstResult, secondResult] = await Promise.all([first, second]);
    expect(firstResult).toBe(true);
    expect(secondResult).toBe(false);
    expect(executeScript).toHaveBeenCalledTimes(1);
  });

  it('injects without pinging when forced (onInstalled) and pings first on startup', async () => {
    const responsiveTab = makeTab({ id: 1, url: 'https://active.example.com/' });
    const inactiveTab = makeTab({ id: 2, url: 'https://restored.example.com/' });
    const discardedTab = makeTab({ id: 3, url: 'https://discarded.example.com/', discarded: true });

    const queryTabs = vi.fn().mockResolvedValue([responsiveTab, inactiveTab, discardedTab]);
    const pingTab = vi
      .fn()
      .mockImplementation(async (tabId: number) => tabId === responsiveTab.id);
    const executeScript = vi.fn().mockResolvedValue(undefined);

    const injector = createTabInjector({
      queryTabs,
      getTab: vi.fn(),
      pingTab,
      executeScript,
    });

    // Startup mode: pings first, only injects inactive non-discarded tabs
    await injector.injectOpenTabs();
    expect(pingTab).toHaveBeenCalledWith(1);
    expect(pingTab).toHaveBeenCalledWith(2);
    expect(pingTab).not.toHaveBeenCalledWith(3);
    expect(executeScript).toHaveBeenCalledTimes(1);
    expect(executeScript).toHaveBeenCalledWith(2);

    vi.clearAllMocks();

    // Force mode (install/update): bypasses ping and refreshes all active/non-discarded tabs
    await injector.injectOpenTabs({ force: true });
    expect(pingTab).not.toHaveBeenCalled();
    expect(executeScript).toHaveBeenCalledTimes(2);
    expect(executeScript).toHaveBeenCalledWith(1);
    expect(executeScript).toHaveBeenCalledWith(2);
  });
});
