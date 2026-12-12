import { useRef, useState, type ChangeEvent } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import type { TrailcastSettings } from '../../shared/defaults';
import { exportSettingsJson, parseImportedSettings } from '../../shared/storage';

interface BackupPanelProps {
  settings: TrailcastSettings;
  onImport: (settings: TrailcastSettings) => Promise<void>;
  onReset: () => Promise<void>;
}

export function BackupPanel({ settings, onImport, onReset }: BackupPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleExport = () => {
    const json = exportSettingsJson(settings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'trailcast-settings.json';
    anchor.click();
    URL.revokeObjectURL(url);
    setStatusMessage({ kind: 'success', text: 'Exported trailcast-settings.json.' });
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const text = await file.text();
    const result = parseImportedSettings(text);
    if (!result.ok) {
      setStatusMessage({ kind: 'error', text: result.error });
      return;
    }

    await onImport(result.settings);
    setStatusMessage({ kind: 'success', text: 'Settings imported and synced.' });
  };

  const handleConfirmReset = async () => {
    await onReset();
    setConfirmReset(false);
    setStatusMessage({ kind: 'success', text: 'Restored default settings.' });
  };

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Backup & Reset
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Export your bindings and appearance as JSON, import a saved configuration, or
          restore Trailcast defaults.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export JSON
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          Import JSON
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Import settings JSON file"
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

      <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Reset to Defaults
        </h3>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
          Restores all default gesture mappings, trail appearance, and sensitivity settings.
        </p>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset All Settings
          </button>
        ) : (
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={handleConfirmReset}
              className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-rose-600"
            >
              Confirm Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
