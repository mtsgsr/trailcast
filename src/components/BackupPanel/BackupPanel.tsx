import { useRef, useState, type ChangeEvent } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import type { TrailcastSettings } from '../../shared/defaults';
import { t } from '../../shared/i18n';
import { exportSettingsJson, parseImportedSettings } from '../../shared/storage';

const MAX_IMPORT_BYTES = 1024 * 1024;
const EXPORT_URL_REVOKE_DELAY_MS = 1000;

interface BackupPanelProps {
  settings: TrailcastSettings;
  onImport: (settings: TrailcastSettings) => Promise<boolean | void>;
  onReset: () => Promise<boolean | void>;
  onResetBindings: () => Promise<boolean | void>;
}

export function BackupPanel({
  settings,
  onImport,
  onReset,
  onResetBindings,
}: BackupPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<'bindings' | 'all' | null>(null);

  const handleExport = () => {
    const json = exportSettingsJson(settings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'trailcast-settings.json';
    anchor.click();
    // Defer revocation so browsers finish starting the blob download before freeing it.
    window.setTimeout(() => URL.revokeObjectURL(url), EXPORT_URL_REVOKE_DELAY_MS);
    setStatusMessage({ kind: 'success', text: t('backupExported') });
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size > MAX_IMPORT_BYTES) {
      setStatusMessage({ kind: 'error', text: t('errorImportFileTooLarge') });
      return;
    }

    let text: string;
    try {
      text = await file.text();
    } catch {
      setStatusMessage({ kind: 'error', text: t('errorInvalidJson') });
      return;
    }

    const result = parseImportedSettings(text);
    if (!result.ok) {
      setStatusMessage({ kind: 'error', text: result.error });
      return;
    }

    const saved = await onImport(result.settings);
    setStatusMessage(
      saved === false ? null : { kind: 'success', text: t('backupImported') },
    );
  };

  const handleConfirmResetBindings = async () => {
    const saved = await onResetBindings();
    setConfirmTarget(null);
    setStatusMessage(
      saved === false ? null : { kind: 'success', text: t('backupRestoredBindings') },
    );
  };

  const handleConfirmReset = async () => {
    const saved = await onReset();
    setConfirmTarget(null);
    setStatusMessage(
      saved === false ? null : { kind: 'success', text: t('backupRestored') },
    );
  };

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          {t('backupHeading')}
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {t('backupSubtitle')}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {t('backupExportJson')}
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          {t('backupImportJson')}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileChange}
          className="hidden"
          aria-label={t('backupImportAria')}
        />
      </div>

      {statusMessage && (
        <p
          role={statusMessage.kind === 'error' ? 'alert' : 'status'}
          className={`text-sm font-medium ${
            statusMessage.kind === 'error'
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {statusMessage.text}
        </p>
      )}

      <div className="space-y-4 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {t('backupResetHeading')}
        </h3>

        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('backupResetBindingsHint')}
          </p>

          {confirmTarget !== 'bindings' ? (
            <button
              type="button"
              onClick={() => setConfirmTarget('bindings')}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t('backupResetBindingsButton')}
            </button>
          ) : (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmResetBindings}
                className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-rose-600"
              >
                {t('backupConfirmResetBindings')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {t('backupCancel')}
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('backupResetDescription')}
          </p>

          {confirmTarget !== 'all' ? (
            <button
              type="button"
              onClick={() => setConfirmTarget('all')}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t('backupResetButton')}
            </button>
          ) : (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmReset}
                className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-rose-600"
              >
                {t('backupConfirmReset')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {t('backupCancel')}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
