import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, type TrailcastSettings } from '../shared/defaults';
import { t } from '../shared/i18n';
import { loadSettings, saveSettings, subscribeSettings } from '../shared/storage';

const SAVED_BADGE_DURATION_MS = 1800;

export interface UpdateSettingsOptions {
  debounceMs?: number;
}

export function useSettings() {
  const [settings, setSettings] = useState<TrailcastSettings>(() =>
    structuredClone(DEFAULT_SETTINGS),
  );
  // Keep a synchronous ref of the latest settings because React 19 queues functional
  // state updaters asynchronously, so mutating an outer variable inside setSettings()
  // leaves it null when reading immediately afterward.
  const settingsRef = useRef<TrailcastSettings>(settings);
  const saveSeqRef = useRef(0);
  const inFlightSavesRef = useRef(0);
  const activeRef = useRef(true);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const savedTimerRef = useRef<number | null>(null);
  const debouncedTimerRef = useRef<number | null>(null);

  const flashSaved = useCallback(() => {
    setJustSaved(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setJustSaved(false);
      savedTimerRef.current = null;
    }, SAVED_BADGE_DURATION_MS);
  }, []);

  const clearDebouncedSave = useCallback(() => {
    if (debouncedTimerRef.current !== null) {
      window.clearTimeout(debouncedTimerRef.current);
      debouncedTimerRef.current = null;
    }
  }, []);

  const persistLatest = useCallback(
    async (seq: number): Promise<boolean> => {
      inFlightSavesRef.current += 1;
      try {
        const persisted = await saveSettings(settingsRef.current);
        // Ignore stale completions so an older slower write never overwrites newer local state.
        if (activeRef.current && seq === saveSeqRef.current) {
          settingsRef.current = persisted;
          setSettings(persisted);
          flashSaved();
        }
        return true;
      } catch {
        if (activeRef.current && seq === saveSeqRef.current) {
          setError(t('errorSaveSettings'));
        }
        return false;
      } finally {
        inFlightSavesRef.current -= 1;
      }
    },
    [flashSaved],
  );

  useEffect(() => {
    activeRef.current = true;

    loadSettings()
      .then((loaded) => {
        if (!activeRef.current) return;
        settingsRef.current = loaded;
        setSettings(loaded);
        setError(null);
      })
      .catch(() => {
        if (!activeRef.current) return;
        setError(t('errorLoadSettings'));
      })
      .finally(() => {
        if (activeRef.current) setIsLoading(false);
      });

    const unsubscribe = subscribeSettings((updated) => {
      if (
        activeRef.current &&
        debouncedTimerRef.current === null &&
        inFlightSavesRef.current === 0
      ) {
        settingsRef.current = updated;
        setSettings(updated);
      }
    });

    return () => {
      activeRef.current = false;
      unsubscribe();
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
      if (debouncedTimerRef.current !== null) {
        window.clearTimeout(debouncedTimerRef.current);
        debouncedTimerRef.current = null;
        void saveSettings(settingsRef.current).catch(() => {});
      }
    };
  }, []);

  const updateSettings = useCallback(
    async (
      updater:
        | Partial<TrailcastSettings>
        | ((prev: TrailcastSettings) => TrailcastSettings),
      options?: UpdateSettingsOptions,
    ): Promise<boolean> => {
      setError(null);
      clearDebouncedSave();
      const next =
        typeof updater === 'function'
          ? updater(settingsRef.current)
          : { ...settingsRef.current, ...updater };

      settingsRef.current = next;
      setSettings(next);
      const seq = ++saveSeqRef.current;

      const debounceMs = options?.debounceMs ?? 0;
      if (debounceMs > 0) {
        debouncedTimerRef.current = window.setTimeout(() => {
          debouncedTimerRef.current = null;
          void persistLatest(seq);
        }, debounceMs);
        return true;
      }

      return persistLatest(seq);
    },
    [clearDebouncedSave, persistLatest],
  );

  const resetSettings = useCallback(async (): Promise<boolean> => {
    setError(null);
    clearDebouncedSave();
    const defaults = structuredClone(DEFAULT_SETTINGS);
    settingsRef.current = defaults;
    setSettings(defaults);
    const seq = ++saveSeqRef.current;
    inFlightSavesRef.current += 1;
    try {
      await saveSettings(defaults);
      if (activeRef.current && seq === saveSeqRef.current) {
        flashSaved();
      }
      return true;
    } catch {
      if (activeRef.current && seq === saveSeqRef.current) {
        setError(t('errorResetSettings'));
      }
      return false;
    } finally {
      inFlightSavesRef.current -= 1;
    }
  }, [clearDebouncedSave, flashSaved]);

  return {
    settings,
    isLoading,
    error,
    justSaved,
    updateSettings,
    resetSettings,
  };
}
