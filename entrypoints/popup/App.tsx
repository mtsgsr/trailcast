import { useEffect, useMemo, useState } from 'react';
import { browser } from 'wxt/browser';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PauseCircle,
  Search,
  Settings,
  ShieldBan,
} from 'lucide-react';
import { GestureTrailIcon } from '@/src/components/GestureTrailIcon/GestureTrailIcon';
import {
  extractHostname,
  isDomainExcluded,
  isRestrictedBrowserUrl,
  normalizeDomainInput,
  toggleSiteExclusion,
} from '@/src/core/domain-matcher';
import { useSettings } from '@/src/hooks/use-settings';
import { getBoundShortcuts, getPreviewShortcuts } from '@/src/shared/actions';
import { formatBypassModifierLabel, formatTriggerButtonLabel } from '@/src/shared/defaults';
import { t } from '@/src/shared/i18n';
import type { OptionsSectionId } from '@/src/shared/options-section';

const PREVIEW_LIMIT = 4;

function renderStatusBadge(enabled: boolean, restricted: boolean, siteExcluded: boolean) {
  if (!enabled) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
        <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
        {t('statusPaused')}
      </span>
    );
  }
  if (restricted) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        {t('statusRestricted')}
      </span>
    );
  }
  if (siteExcluded) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
        <ShieldBan className="h-3.5 w-3.5" aria-hidden="true" />
        {t('statusSitePaused')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      {t('statusActive')}
    </span>
  );
}

export function App() {
  const { settings, isLoading, updateSettings } = useSettings();
  const [tabUrl, setTabUrl] = useState<string | undefined>(undefined);
  const [showAllShortcuts, setShowAllShortcuts] = useState(false);
  const [shortcutQuery, setShortcutQuery] = useState('');

  useEffect(() => {
    browser.tabs
      .query({ active: true, currentWindow: true })
      .then((tabs) => {
        setTabUrl(tabs[0]?.url);
      })
      .catch(() => {
        setTabUrl(undefined);
      });
  }, []);

  const boundShortcuts = useMemo(
    () => getBoundShortcuts(settings.bindings, settings.linkBindings),
    [settings.bindings, settings.linkBindings],
  );

  const previewShortcuts = useMemo(
    () => getPreviewShortcuts(boundShortcuts, PREVIEW_LIMIT),
    [boundShortcuts],
  );

  const filteredAllShortcuts = useMemo(() => {
    const normalized = shortcutQuery.trim().toLowerCase();
    if (!normalized) return boundShortcuts;
    const compact = normalized.replace(/\s+/g, '');
    return boundShortcuts.filter((item) => {
      const compactArrows = item.arrows.replace(/\s+/g, '');
      return (
        item.label.toLowerCase().includes(normalized) ||
        item.sequence.toLowerCase().includes(compact) ||
        item.arrows.includes(normalized) ||
        compactArrows.includes(compact)
      );
    });
  }, [boundShortcuts, shortcutQuery]);

  const visibleShortcuts = showAllShortcuts ? filteredAllShortcuts : previewShortcuts;

  const restricted = isRestrictedBrowserUrl(tabUrl);
  const rawHostname = tabUrl ? extractHostname(tabUrl) : null;
  const siteDomain = rawHostname ? (normalizeDomainInput(rawHostname) ?? rawHostname) : null;
  const siteExcluded = tabUrl ? isDomainExcluded(tabUrl, settings.excludedDomains) : false;

  const toggleMaster = () => {
    void updateSettings((prev) => ({ ...prev, enabled: !prev.enabled }));
  };

  const toggleCurrentSite = () => {
    void updateSettings((prev) => {
      const result = toggleSiteExclusion(tabUrl, prev.excludedDomains);
      if (!result.changed) return prev;
      return { ...prev, excludedDomains: result.excludedDomains };
    });
  };

  const openOptions = () => {
    void browser.runtime.openOptionsPage();
  };

  const openOptionsSection = async (section: OptionsSectionId) => {
    const baseUrl = browser.runtime.getURL('/options.html');
    const targetUrl = `${baseUrl}#${section}`;

    try {
      const existingTabs = await browser.tabs.query({ url: `${baseUrl}*` });
      const existingTab = existingTabs.find(
        (tab) => tab.id !== undefined && tab.url?.startsWith(baseUrl),
      );

      if (existingTab?.id !== undefined) {
        await browser.tabs.update(existingTab.id, { url: targetUrl, active: true });
        if (existingTab.windowId !== undefined) {
          await browser.windows?.update?.(existingTab.windowId, { focused: true }).catch(() => {});
        }
        return;
      }

      await browser.tabs.create({ url: targetUrl });
    } catch {
      await browser.runtime.openOptionsPage().catch(() => {});
    }
  };

  const pausedDimClass = settings.enabled ? '' : 'opacity-50 transition-opacity';

  return (
    <main className="w-[320px] space-y-4 bg-white p-4 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <img src="/icon/32.png" alt="" className="h-6 w-6 rounded" />
          <h1 className="text-sm font-semibold tracking-tight">Trailcast</h1>
        </div>
        {renderStatusBadge(settings.enabled, restricted, siteExcluded)}
      </header>

      <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <span className="block text-sm font-medium">{t('popupGesturesTitle')}</span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('popupDragHint', formatTriggerButtonLabel(settings.triggerButton))}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.enabled}
          aria-label={t('popupToggleAria')}
          disabled={isLoading}
          onClick={toggleMaster}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 ${
            settings.enabled ? 'bg-rose-600' : 'bg-zinc-300 dark:bg-zinc-700'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
              settings.enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {restricted ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{t('popupRestrictedNotice')}</p>
        </div>
      ) : (
        siteDomain && (
          <div
            data-testid="popup-site-card"
            className={`flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2.5 dark:border-zinc-800 ${pausedDimClass}`}
          >
            <div className="min-w-0">
              <span className="block text-[11px] uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                {t('popupCurrentSite')}
              </span>
              <span className="block truncate font-mono text-xs font-medium">
                {siteDomain}
              </span>
            </div>
            <button
              type="button"
              onClick={toggleCurrentSite}
              className="shrink-0 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {siteExcluded ? t('popupResumeHere') : t('popupPauseHere')}
            </button>
          </div>
        )
      )}

      <div
        data-testid="popup-shortcuts-card"
        className={`rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900 ${pausedDimClass}`}
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            {t('popupShortcutsHeading')}
          </span>
          <button
            type="button"
            onClick={() => void openOptionsSection('gestures')}
            className="text-[11px] font-medium text-rose-600 transition hover:underline focus-visible:outline-2 focus-visible:outline-rose-600 dark:text-rose-400"
          >
            {t('popupEditGestures')}
          </button>
        </div>

        {boundShortcuts.length === 0 ? (
          <p className="text-center text-zinc-500 dark:text-zinc-400">{t('popupNoGestures')}</p>
        ) : (
          <>
            {showAllShortcuts && (
              <div className="relative mb-2">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label={t('popupSearchAria')}
                  placeholder={t('popupSearchPlaceholder')}
                  value={shortcutQuery}
                  onChange={(e) => setShortcutQuery(e.target.value)}
                  className="w-full rounded-md border border-zinc-200 bg-white py-1 pr-2.5 pl-7 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>
            )}

            {visibleShortcuts.length === 0 ? (
              <p role="status" className="py-3 text-center text-zinc-500 dark:text-zinc-400">
                {t('popupNoSearchMatch')}
              </p>
            ) : (
              <ul
                role="list"
                className={`space-y-1.5 ${showAllShortcuts ? 'max-h-40 overflow-y-auto pr-1' : ''}`}
              >
                {visibleShortcuts.map((item) => (
                  <li key={`${item.isLink ? 'link' : 'std'}-${item.id}`} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-zinc-600 dark:text-zinc-400">
                        {item.label}
                      </span>
                      {item.isLink && (
                        <span className="shrink-0 rounded bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                          {t('badgeLinkOverride')}
                        </span>
                      )}
                    </span>
                    <span
                      title={item.arrows}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-800"
                    >
                      <GestureTrailIcon
                        sequence={item.sequence}
                        color={settings.trail.color}
                        size={20}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {boundShortcuts.length > PREVIEW_LIMIT && (
              <button
                type="button"
                aria-expanded={showAllShortcuts}
                onClick={() => {
                  const next = !showAllShortcuts;
                  setShowAllShortcuts(next);
                  if (!next) setShortcutQuery('');
                }}
                className="mt-2 flex w-full items-center justify-center gap-1 border-t border-zinc-200 pt-2 text-[11px] font-medium text-zinc-600 transition hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                {showAllShortcuts ? (
                  <>
                    {t('popupShowFewer')}
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </>
                ) : (
                  <>
                    {t('popupShowAll', String(boundShortcuts.length))}
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </>
                )}
              </button>
            )}
          </>
        )}
      </div>

      <button
        type="button"
        onClick={openOptions}
        className="flex w-full items-center justify-center gap-2 rounded-md bg-zinc-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
      >
        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
        {t('popupOpenSettings')}
      </button>

      {settings.enabled && !restricted && !siteExcluded && settings.bypassModifier !== 'none' && (
        <p className="text-center text-[11px] text-zinc-500 dark:text-zinc-400">
          {t('popupBypassTipBefore')}{' '}
          <strong className="font-medium text-zinc-700 dark:text-zinc-300">
            {formatBypassModifierLabel(settings.bypassModifier)} +{' '}
            {formatTriggerButtonLabel(settings.triggerButton).toLowerCase()}
          </strong>{' '}
          {t('popupBypassTipAfter')}
        </p>
      )}
    </main>
  );
}
