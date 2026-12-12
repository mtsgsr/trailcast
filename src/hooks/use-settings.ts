import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, type TrailcastSettings } from '../shared/defaults';
import { t } from '../shared/i18n';
import { loadSettings, saveSettings, subscribeSettings } from '../shared/storage';

const SAVED_BADGE_DURATION_MS = 1800;

export function useSettings() {
  const [settings, setSettings] = useState<TrailcastSettings>(() =>
    structuredClone(DEFAULT_SETTINGS),
  );
  // Keep a synchronous ref of the latest settings because React 19 queues functional
  // state updaters asynchronously, so mutating an outer variable inside setSettings()
  // leaves it null when reading immediately afterward.
  const settingsRef = useRef<TrailcastSettings>(settings);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    let active = true;

    loadSettings()
      .then((loaded) => {
        if (!active) return;
        settingsRef.current = loaded;
        setSettings(loaded);
        setError(null);
      })
      .catch(() => {
        if (!active) return;
        setError(t('errorLoadSettings'));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    const unsubscribe = subscribeSettings((updated) => {
      if (active) {
        settingsRef.current = updated;
        setSettings(updated);
      }
    });

    return () => {
      active = false;
      unsubscribe();
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
    };
  }, []);

  const updateSettings = useCallback(
    async (
      updater:
        | Partial<TrailcastSettings>
        | ((prev: TrailcastSettings) => TrailcastSettings),
    ) => {
      setError(null);
      const next =
        typeof updater === 'function'
          ? updater(settingsRef.current)
          : { ...settingsRef.current, ...updater };

      settingsRef.current = next;
      setSettings(next);

      try {
        const persisted = await saveSettings(next);
        settingsRef.current = persisted;
        setSettings(persisted);
        flashSaved();
      } catch {
        setError(t('errorSaveSettings'));
      }
    },
    [flashSaved],
  );

  const resetSettings = useCallback(async () => {
    setError(null);
    const defaults = structuredClone(DEFAULT_SETTINGS);
    settingsRef.current = defaults;
    setSettings(defaults);
    try {
      await saveSettings(defaults);
      flashSaved();
    } catch {
      setError(t('errorResetSettings'));
    }
  }, [flashSaved]);

  return {
    settings,
    isLoading,
    error,
    justSaved,
    updateSettings,
    resetSettings,
  };
}
