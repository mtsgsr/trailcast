import { browser, type Browser } from 'wxt/browser';
import { resolveToolbarBadge } from '@/src/core/badge-state';
import { isInjectableTab, toggleSiteExclusion } from '@/src/core/domain-matcher';
import { createTabInjector } from '@/src/core/tab-injection';
import { createWheelSwitchThrottle } from '@/src/core/wheel-throttle';
import type { ActionId } from '@/src/shared/actions';
import {
  DEFAULT_SETTINGS,
  WHEEL_SPEED_PRESETS,
  type TrailcastSettings,
} from '@/src/shared/defaults';
import { t } from '@/src/shared/i18n';
import {
  isGetTabUrlMessage,
  isPingAck,
  isTrailcastMessage,
  type ShowHudNoticeMessage,
} from '@/src/shared/messages';
import {
  hasStoredSettings,
  loadSettings,
  saveSettings,
  subscribeSettings,
} from '@/src/shared/storage';

async function switchRelativeTab(
  currentTab: Browser.tabs.Tab,
  offset: -1 | 1,
): Promise<void> {
  if (currentTab.windowId === undefined) return;
  const tabs = await browser.tabs.query({ windowId: currentTab.windowId });
  if (tabs.length <= 1) return;

  const currentIdx = tabs.findIndex((t) => t.id === currentTab.id);
  if (currentIdx === -1) return;

  const targetIdx = (currentIdx + offset + tabs.length) % tabs.length;
  const targetTab = tabs[targetIdx];
  if (targetTab?.id !== undefined) {
    await browser.tabs.update(targetTab.id, { active: true });
  }
}

async function closeMultipleTabs(
  currentTab: Browser.tabs.Tab,
  predicate: (tab: Browser.tabs.Tab) => boolean,
): Promise<void> {
  if (currentTab.windowId === undefined) return;
  const tabs = await browser.tabs.query({ windowId: currentTab.windowId });
  const idsToClose = tabs
    .filter((tab) => !tab.pinned && tab.id !== undefined && predicate(tab))
    .map((tab) => tab.id as number);

  if (idsToClose.length > 0) {
    await browser.tabs.remove(idsToClose);
  }
}

async function executeAction(
  actionId: ActionId,
  tab: Browser.tabs.Tab | undefined,
  linkUrl: string | undefined,
  settings: TrailcastSettings,
): Promise<void> {
  const tabId = tab?.id;

  switch (actionId) {
    case 'historyBack':
      if (tabId !== undefined) await browser.tabs.goBack(tabId);
      return;
    case 'historyForward':
      if (tabId !== undefined) await browser.tabs.goForward(tabId);
      return;
    case 'reloadTab':
      if (tabId !== undefined) await browser.tabs.reload(tabId);
      return;
    case 'hardReload':
      if (tabId !== undefined) await browser.tabs.reload(tabId, { bypassCache: true });
      return;
    case 'newTab':
      await browser.tabs.create(
        tab ? { index: tab.index + 1, windowId: tab.windowId } : {},
      );
      return;
    case 'closeTab':
      if (tabId !== undefined) {
        if (settings.protectPinnedTabs && tab?.pinned) {
          const notice: ShowHudNoticeMessage = {
            type: 'SHOW_HUD_NOTICE',
            badge: t('noticeBadgeProtected'),
            label: t('noticePinnedTabProtected'),
          };
          await browser.tabs.sendMessage(tabId, notice, { frameId: 0 }).catch(() => {
            // Ignore tabs where the content script is unavailable
          });
          return;
        }
        await browser.tabs.remove(tabId);
      }
      return;
    case 'reopenClosedTab':
      await browser.sessions.restore();
      return;
    case 'duplicateTab':
      if (tabId !== undefined) await browser.tabs.duplicate(tabId);
      return;
    case 'previousTab':
      if (tab) await switchRelativeTab(tab, -1);
      return;
    case 'nextTab':
      if (tab) await switchRelativeTab(tab, 1);
      return;
    case 'pinTab':
      if (tabId !== undefined && tab) {
        await browser.tabs.update(tabId, { pinned: !tab.pinned });
      }
      return;
    case 'muteTab':
      if (tabId !== undefined && tab) {
        await browser.tabs.update(tabId, { muted: !tab.mutedInfo?.muted });
      }
      return;
    case 'closeOtherTabs':
      if (tab) await closeMultipleTabs(tab, (t) => t.id !== tab.id);
      return;
    case 'closeTabsToRight':
      if (tab) await closeMultipleTabs(tab, (t) => t.index > tab.index);
      return;
    case 'newWindow':
      await browser.windows.create({});
      return;
    case 'newPrivateWindow':
      await browser.windows.create({ incognito: true });
      return;
    case 'zoomIn':
      if (tabId !== undefined) {
        const current = await browser.tabs.getZoom(tabId);
        await browser.tabs.setZoom(tabId, Math.min(3, Math.round((current + 0.1) * 10) / 10));
      }
      return;
    case 'zoomOut':
      if (tabId !== undefined) {
        const current = await browser.tabs.getZoom(tabId);
        await browser.tabs.setZoom(tabId, Math.max(0.3, Math.round((current - 0.1) * 10) / 10));
      }
      return;
    case 'zoomReset':
      if (tabId !== undefined) await browser.tabs.setZoom(tabId, 0);
      return;
    case 'closeWindow':
      if (tab?.windowId !== undefined) await browser.windows.remove(tab.windowId);
      return;
    case 'toggleFullscreen':
      if (tab?.windowId !== undefined) {
        const win = await browser.windows.get(tab.windowId);
        await browser.windows.update(tab.windowId, {
          state: win.state === 'fullscreen' ? 'normal' : 'fullscreen',
        });
      }
      return;
    case 'openLinkInBackground':
      if (linkUrl) {
        await browser.tabs.create({
          url: linkUrl,
          active: false,
          ...(tab ? { index: tab.index + 1, windowId: tab.windowId } : {}),
        });
      }
      return;
    case 'openLinkInForeground':
      if (linkUrl) {
        await browser.tabs.create({
          url: linkUrl,
          active: true,
          ...(tab ? { index: tab.index + 1, windowId: tab.windowId } : {}),
        });
      }
      return;
    case 'scrollTop':
    case 'scrollBottom':
    case 'scrollPageUp':
    case 'scrollPageDown':
    case 'copyUrl':
    case 'copyLinkUrl':
      // Handled directly in the content script for zero-latency execution and clipboard access
      return;
  }
}

interface ToolbarActionApi {
  setBadgeText: (details: { text: string; tabId?: number }) => Promise<void> | void;
  setBadgeBackgroundColor: (details: { color: string; tabId?: number }) => Promise<void> | void;
  setBadgeTextColor?: (details: { color: string; tabId?: number }) => Promise<void> | void;
  setTitle: (details: { title: string; tabId?: number }) => Promise<void> | void;
}

function getToolbarActionApi(): ToolbarActionApi | undefined {
  const raw = browser as unknown as {
    action?: ToolbarActionApi;
    browserAction?: ToolbarActionApi;
  };
  return raw.action ?? raw.browserAction;
}

async function syncTabBadge(
  tabId: number,
  url: string | undefined,
  settings: TrailcastSettings,
): Promise<void> {
  const actionApi = getToolbarActionApi();
  if (!actionApi) return;

  const badge = resolveToolbarBadge(url, settings);
  try {
    await actionApi.setBadgeText({ text: badge.text, tabId });
    await actionApi.setBadgeBackgroundColor({ color: badge.color, tabId });
    if (badge.text) {
      await actionApi.setBadgeTextColor?.({ color: '#FFFFFF', tabId });
    }
    await actionApi.setTitle({ title: badge.title, tabId });
  } catch {
    // Ignore closed tabs or browsers without tab-scoped badge APIs
  }
}

async function syncActiveTabBadges(settings: TrailcastSettings): Promise<void> {
  const tabs = await browser.tabs.query({ active: true });
  await Promise.allSettled(
    tabs
      .filter((tab): tab is Browser.tabs.Tab & { id: number } => typeof tab.id === 'number')
      .map((tab) => syncTabBadge(tab.id, tab.url, settings)),
  );
}

const wheelSwitchThrottle = createWheelSwitchThrottle();

const tabInjector = createTabInjector({
  queryTabs: async () => {
    if (!browser.scripting?.executeScript) return [];
    const tabs = await browser.tabs.query({ url: ['http://*/*', 'https://*/*'] });
    return tabs.filter(
      (tab): tab is Browser.tabs.Tab & { id: number } => isInjectableTab(tab),
    );
  },
  getTab: async (tabId) => {
    if (!browser.scripting?.executeScript) return undefined;
    return browser.tabs.get(tabId);
  },
  pingTab: async (tabId) => {
    const response: unknown = await browser.tabs.sendMessage(
      tabId,
      { type: 'PING' },
      { frameId: 0 },
    );
    return isPingAck(response);
  },
  executeScript: async (tabId) => {
    if (!browser.scripting?.executeScript) return;
    await browser.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ['/content-scripts/content.js'],
    });
  },
});

async function initializeInstallDefaults(): Promise<void> {
  const alreadyConfigured = await hasStoredSettings();
  if (!alreadyConfigured) {
    let doubleRightClickContextMenu = false;
    try {
      const platform = await browser.runtime.getPlatformInfo();
      doubleRightClickContextMenu = platform.os === 'mac' || platform.os === 'linux';
    } catch {
      // Default to false when platform info is unavailable
    }

    await saveSettings({
      ...structuredClone(DEFAULT_SETTINGS),
      doubleRightClickContextMenu,
    });
  }

  const welcomeUrl = `${browser.runtime.getURL('/options.html')}?welcome=1`;
  await browser.tabs.create({ url: welcomeUrl });
}

export default defineBackground(() => {
  let cachedSettings: TrailcastSettings = structuredClone(DEFAULT_SETTINGS);

  void loadSettings().then((loaded) => {
    cachedSettings = loaded;
    void syncActiveTabBadges(cachedSettings);
  });

  subscribeSettings((updated) => {
    cachedSettings = updated;
    void syncActiveTabBadges(cachedSettings);
  });

  browser.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
      void initializeInstallDefaults().catch(() => {
        // Ignore install initialization errors on restricted contexts
      });
    }

    if (details.reason === 'install' || details.reason === 'update') {
      void tabInjector.injectOpenTabs({ force: true }).catch(() => {
        // Ignore unexpected tab query errors on restricted browser contexts
      });
    }

    void syncActiveTabBadges(cachedSettings);
  });

  browser.runtime.onStartup?.addListener(() => {
    void tabInjector.injectOpenTabs().catch(() => {
      // Ignore unexpected tab query errors on browser startup
    });
    void loadSettings().then((loaded) => {
      cachedSettings = loaded;
      void syncActiveTabBadges(cachedSettings);
    });
  });

  browser.tabs.onActivated?.addListener((activeInfo) => {
    void browser.tabs
      .get(activeInfo.tabId)
      .then((tab) => syncTabBadge(activeInfo.tabId, tab.url, cachedSettings))
      .catch(() => {
        // Ignore closed tabs during rapid switching
      });

    void tabInjector.handleTabActivated(activeInfo.tabId).catch(() => {
      // Ignore closed or restricted tabs during rapid tab switching
    });
  });

  browser.tabs.onUpdated?.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url !== undefined || changeInfo.status === 'complete') {
      void syncTabBadge(tabId, tab.url, cachedSettings);
    }
    if (!browser.scripting?.executeScript) return;
    void tabInjector.handleTabUpdated(tabId, changeInfo, tab).catch(() => {
      // Ignore closed or restricted tabs during load updates
    });
  });

  browser.commands?.onCommand.addListener((command) => {
    if (command !== 'toggle-site-pause') return;
    void (async () => {
      const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) return;

      const current = await loadSettings();
      const result = toggleSiteExclusion(activeTab.url, current.excludedDomains);
      if (!result.changed) return;

      const next = await saveSettings({
        ...current,
        excludedDomains: result.excludedDomains,
      });
      cachedSettings = next;
      await syncTabBadge(activeTab.id, activeTab.url, next);

      const notice: ShowHudNoticeMessage = {
        type: 'SHOW_HUD_NOTICE',
        badge: result.paused ? t('noticeBadgePaused') : t('noticeBadgeActive'),
        label: result.paused
          ? t('noticePausedOnSite', result.domain)
          : t('noticeResumedOnSite', result.domain),
      };
      await browser.tabs.sendMessage(activeTab.id, notice, { frameId: 0 }).catch(() => {
        // Ignore tabs where the content script is unavailable
      });
    })().catch(() => {
      // Ignore unexpected command errors on restricted tabs
    });
  });

  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    if (isGetTabUrlMessage(message)) {
      sendResponse(sender.tab?.url ?? null);
      return;
    }

    if (!isTrailcastMessage(message)) {
      return;
    }

    if (
      message.source === 'wheel' &&
      (message.actionId === 'previousTab' || message.actionId === 'nextTab') &&
      sender.tab?.windowId !== undefined &&
      !wheelSwitchThrottle.shouldAllow(
        sender.tab.windowId,
        Date.now(),
        WHEEL_SPEED_PRESETS[cachedSettings.wheelSpeed].cooldownMs,
      )
    ) {
      return;
    }

    void executeAction(message.actionId, sender.tab, message.linkUrl, cachedSettings).catch(() => {
      // Ignore browser errors such as goBack with empty history or disallowed incognito
    });
  });
});
