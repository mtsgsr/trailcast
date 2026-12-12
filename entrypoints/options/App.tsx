import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { Archive, Ban, Check, MousePointerClick, Palette, X } from 'lucide-react';
import { AppearanceForm } from '@/src/components/AppearanceForm/AppearanceForm';
import { BackupPanel } from '@/src/components/BackupPanel/BackupPanel';
import { BlocklistManager } from '@/src/components/BlocklistManager/BlocklistManager';
import { GesturePad } from '@/src/components/GesturePad/GesturePad';
import { GestureTable } from '@/src/components/GestureTable/GestureTable';
import { useSettings } from '@/src/hooks/use-settings';
import { formatGestureArrows } from '@/src/shared/actions';
import { formatTriggerButtonLabel } from '@/src/shared/defaults';

type SectionId = 'gestures' | 'appearance' | 'excluded' | 'backup';

const NAV_ITEMS: ReadonlyArray<{
  id: SectionId;
  label: string;
  icon: typeof MousePointerClick;
}> = [
  { id: 'gestures', label: 'Gestures', icon: MousePointerClick },
  { id: 'appearance', label: 'Appearance & Feel', icon: Palette },
  { id: 'excluded', label: 'Excluded Sites', icon: Ban },
  { id: 'backup', label: 'Backup & Reset', icon: Archive },
];

export function App() {
  const { settings, isLoading, error, justSaved, updateSettings, resetSettings } = useSettings();
  const [activeSection, setActiveSection] = useState<SectionId>('gestures');
  const [showWelcome, setShowWelcome] = useState(
    () => new URLSearchParams(window.location.search).get('welcome') === '1',
  );
  const [pauseShortcut, setPauseShortcut] = useState<string | null>('Alt+Shift+P');

  useEffect(() => {
    const syncPauseShortcut = () => {
      void browser.commands
        ?.getAll?.()
        .then((commands) => {
          const match = commands.find((cmd) => cmd.name === 'toggle-site-pause');
          setPauseShortcut(match?.shortcut || null);
        })
        .catch(() => {
          // Keep existing label if the commands API is unavailable
        });
    };

    syncPauseShortcut();
    window.addEventListener('focus', syncPauseShortcut);
    return () => window.removeEventListener('focus', syncPauseShortcut);
  }, []);

  const openShortcutSettings = () => {
    const commandsApi = browser.commands as unknown as
      | { openShortcutSettings?: () => Promise<void> }
      | undefined;
    if (typeof commandsApi?.openShortcutSettings === 'function') {
      void commandsApi.openShortcutSettings().catch(() => {});
      return;
    }
    void browser.tabs.create({ url: 'chrome://extensions/shortcuts' }).catch(() => {});
  };

  const dismissWelcome = () => {
    setShowWelcome(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has('welcome')) {
      url.searchParams.delete('welcome');
      window.history.replaceState({}, '', url.toString());
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <img src="/icon/48.png" alt="" className="h-8 w-8 rounded-md" />
            <div>
              <h1 className="text-base font-semibold tracking-tight">Trailcast Settings</h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Fast, customizable mouse gestures for every webpage
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {justSaved && (
              <span
                role="status"
                className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Saved
              </span>
            )}

            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
              <span className="text-xs text-zinc-600 dark:text-zinc-400">
                {settings.enabled ? 'Enabled' : 'Paused'}
              </span>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => void updateSettings({ enabled: e.target.checked })}
                className="h-4 w-4 accent-rose-600"
              />
            </label>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 md:grid-cols-[220px_1fr]">
        <nav aria-label="Settings sections" className="flex flex-wrap gap-1 md:flex-col">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveSection(item.id)}
                className={`inline-flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-rose-600 ${
                  active
                    ? 'bg-rose-600 text-white'
                    : 'text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <main className="min-w-0 space-y-6">
          {showWelcome && (
            <section
              aria-labelledby="quickstart-heading"
              className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="quickstart-heading"
                    className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
                  >
                    Welcome to Trailcast — Quick Start
                  </h2>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    Hold {formatTriggerButtonLabel(settings.triggerButton).toLowerCase()} and drag on
                    any webpage to trigger an action. Try it on the pad below:
                  </p>
                </div>

                <button
                  type="button"
                  aria-label="Dismiss quick start"
                  onClick={dismissWelcome}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-rose-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100">
                  {formatGestureArrows('L')} Back
                </span>
                <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100">
                  {formatGestureArrows('DR')} Close Tab
                </span>
                <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100">
                  {formatGestureArrows('RU')} New Tab
                </span>
              </div>

              <GesturePad mode="sandbox" settings={settings} />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={dismissWelcome}
                  className="rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Dismiss
                </button>
              </div>
            </section>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {isLoading ? (
            <div
              role="status"
              aria-busy="true"
              aria-label="Loading settings"
              className="space-y-3"
            >
              <div className="h-10 animate-pulse rounded-md bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-40 animate-pulse rounded-md bg-zinc-200 dark:bg-zinc-800" />
            </div>
          ) : (
            <>
              {activeSection === 'gestures' && (
                <GestureTable
                  settings={settings}
                  onUpdateBindings={(bindings, linkBindings) =>
                    void updateSettings({ bindings, linkBindings })
                  }
                />
              )}

              {activeSection === 'appearance' && (
                <AppearanceForm
                  settings={settings}
                  onChange={(updater) => void updateSettings(updater)}
                />
              )}

              {activeSection === 'excluded' && (
                <BlocklistManager
                  domains={settings.excludedDomains}
                  bypassModifier={settings.bypassModifier}
                  triggerButton={settings.triggerButton}
                  pauseShortcut={pauseShortcut}
                  onOpenShortcuts={openShortcutSettings}
                  onChange={(excludedDomains) => void updateSettings({ excludedDomains })}
                />
              )}

              {activeSection === 'backup' && (
                <BackupPanel
                  settings={settings}
                  onImport={async (imported) => {
                    await updateSettings(imported);
                  }}
                  onReset={resetSettings}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
