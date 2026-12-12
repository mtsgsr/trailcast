import { useEffect, useMemo, useState } from 'react';
import { browser } from 'wxt/browser';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PauseCircle,
  Settings,
  ShieldBan,
} from 'lucide-react';
import {
  extractHostname,
  isDomainExcluded,
  isRestrictedBrowserUrl,
  normalizeDomainInput,
} from '@/src/core/domain-matcher';
import { useSettings } from '@/src/hooks/use-settings';
import { ACTION_CATALOG, formatGestureArrows, type ActionId } from '@/src/shared/actions';
import { formatBypassModifierLabel } from '@/src/shared/defaults';

const PREVIEW_LIMIT = 4;

export function App() {
  const { settings, isLoading, updateSettings } = useSettings();
  const [tabUrl, setTabUrl] = useState<string | undefined>(undefined);
  const [showAllShortcuts, setShowAllShortcuts] = useState(false);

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

  const boundShortcuts = useMemo(() => {
    const seqByAction = new Map<ActionId, string>();
    for (const [seq, id] of Object.entries(settings.bindings)) {
      if (!seqByAction.has(id)) seqByAction.set(id, seq);
    }
    return ACTION_CATALOG.flatMap((action) => {
      const seq = seqByAction.get(action.id);
      return seq ? [{ id: action.id, label: action.label, arrows: formatGestureArrows(seq) }] : [];
    });
  }, [settings.bindings]);

  const visibleShortcuts = showAllShortcuts
    ? boundShortcuts
    : boundShortcuts.slice(0, PREVIEW_LIMIT);

  const restricted = isRestrictedBrowserUrl(tabUrl);
  const rawHostname = tabUrl ? extractHostname(tabUrl) : null;
  const siteDomain = rawHostname ? (normalizeDomainInput(rawHostname) ?? rawHostname) : null;
  const siteExcluded = tabUrl ? isDomainExcluded(tabUrl, settings.excludedDomains) : false;

  const toggleMaster = () => {
    void updateSettings((prev) => ({ ...prev, enabled: !prev.enabled }));
  };

  const toggleCurrentSite = () => {
    if (!siteDomain) return;
    void updateSettings((prev) => {
      const nextDomains = siteExcluded
        ? prev.excludedDomains.filter(
            (d) =>
              !(
                siteDomain === d ||
                siteDomain.endsWith(`.${d}`) ||
                rawHostname === d ||
                rawHostname?.endsWith(`.${d}`)
              ),
          )
        : [...prev.excludedDomains, siteDomain];
      return { ...prev, excludedDomains: nextDomains };
    });
  };

  const openOptions = () => {
    void browser.runtime.openOptionsPage();
  };

  const statusBadge = !settings.enabled ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
      <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
      Paused
    </span>
  ) : restricted ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
      Restricted
    </span>
  ) : siteExcluded ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
      <ShieldBan className="h-3.5 w-3.5" aria-hidden="true" />
      Site Paused
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      Active
    </span>
  );

  return (
    <main className="w-[320px] space-y-4 bg-white p-4 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <img src="/icon/32.png" alt="" className="h-6 w-6 rounded" />
          <h1 className="text-sm font-semibold tracking-tight">Trailcast</h1>
        </div>
        {statusBadge}
      </header>

      <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <span className="block text-sm font-medium">Mouse Gestures</span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Right-click drag anywhere on pages
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.enabled}
          aria-label="Toggle mouse gestures"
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
          <p>
            Browser system pages (such as settings, internal pages, and extension stores) block
            all extensions from running gestures.
          </p>
        </div>
      ) : (
        siteDomain && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
            <div className="min-w-0">
              <span className="block text-[11px] uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Current site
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
              {siteExcluded ? 'Resume here' : 'Pause here'}
            </button>
          </div>
        )
      )}

      <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
        {boundShortcuts.length === 0 ? (
          <p className="text-center text-zinc-500 dark:text-zinc-400">
            No gestures assigned yet. Open Settings to bind actions.
          </p>
        ) : (
          <>
            <ul role="list" className="space-y-1.5">
              {visibleShortcuts.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2">
                  <span className="truncate text-zinc-600 dark:text-zinc-400">
                    {item.label}
                  </span>
                  <span className="shrink-0 font-semibold tracking-wider text-zinc-900 dark:text-zinc-100">
                    {item.arrows}
                  </span>
                </li>
              ))}
            </ul>

            {boundShortcuts.length > PREVIEW_LIMIT && (
              <button
                type="button"
                aria-expanded={showAllShortcuts}
                onClick={() => setShowAllShortcuts((prev) => !prev)}
                className="mt-2 flex w-full items-center justify-center gap-1 border-t border-zinc-200 pt-2 text-[11px] font-medium text-zinc-600 transition hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                {showAllShortcuts ? (
                  <>
                    Show fewer
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </>
                ) : (
                  <>
                    Show all ({boundShortcuts.length})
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
        Open Settings
      </button>

      {settings.enabled && !restricted && !siteExcluded && settings.bypassModifier !== 'none' && (
        <p className="text-center text-[11px] text-zinc-500 dark:text-zinc-400">
          Hold <strong className="font-medium text-zinc-700 dark:text-zinc-300">{formatBypassModifierLabel(settings.bypassModifier)} + right-click</strong> to bypass gestures once.
        </p>
      )}
    </main>
  );
}
