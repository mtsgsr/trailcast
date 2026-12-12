export type RestorableWindowState = 'normal' | 'maximized';

export interface WindowSnapshot {
  id?: number;
  state?: string;
}

export interface WindowFullscreenDeps {
  getWindow: (windowId: number) => Promise<WindowSnapshot | undefined>;
  updateWindowState: (
    windowId: number,
    state: 'normal' | 'maximized' | 'fullscreen',
  ) => Promise<unknown>;
  loadStoredStates?: () => Promise<Record<string, RestorableWindowState>>;
  saveStoredStates?: (states: Record<string, RestorableWindowState>) => Promise<void>;
  delay?: (ms: number) => Promise<void>;
  now?: () => number;
}

const POST_RESTORE_CHECK_DELAY_MS = 120;
const TRANSITION_GUARD_MS = 500;
const UNMAXIMIZE_CONFIRM_DELAY_MS = 150;

function serializeStateMap(
  map: Map<number, RestorableWindowState>,
): Record<string, RestorableWindowState> {
  const out: Record<string, RestorableWindowState> = {};
  for (const [windowId, state] of map.entries()) {
    out[String(windowId)] = state;
  }
  return out;
}

/**
 * Tracks each window's pre-fullscreen state (`maximized` vs `normal`) across
 * gesture toggles and OS/F11 transitions so exiting fullscreen restores the
 * previous state cleanly even when Chromium fires transient `normal` bounds events
 * or drops `fullscreen -> maximized`.
 */
export function createWindowFullscreenController({
  getWindow,
  updateWindowState,
  loadStoredStates,
  saveStoredStates,
  delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = () => Date.now(),
}: WindowFullscreenDeps) {
  const stateByWindow = new Map<number, RestorableWindowState>();
  const inFlightTransitions = new Set<number>();
  const suppressBoundsUntil = new Map<number, number>();
  let hydrated = false;
  let hydrationPromise: Promise<void> | null = null;

  const ensureHydrated = async (): Promise<void> => {
    if (hydrated) return;
    if (!loadStoredStates) {
      hydrated = true;
      return;
    }
    if (!hydrationPromise) {
      hydrationPromise = loadStoredStates()
        .then((stored) => {
          for (const [key, value] of Object.entries(stored)) {
            const windowId = Number(key);
            if (
              Number.isInteger(windowId) &&
              !stateByWindow.has(windowId) &&
              (value === 'normal' || value === 'maximized')
            ) {
              stateByWindow.set(windowId, value);
            }
          }
          hydrated = true;
        })
        .catch(() => {
          hydrated = true;
        });
    }
    await hydrationPromise;
  };

  const persistStates = async (): Promise<void> => {
    if (!saveStoredStates) return;
    await saveStoredStates(serializeStateMap(stateByWindow)).catch(() => {
      // Ignore storage write errors in restricted browser contexts
    });
  };

  const isBoundsSuppressed = (windowId: number): boolean =>
    inFlightTransitions.has(windowId) || now() < (suppressBoundsUntil.get(windowId) ?? 0);

  const recordWindowState = async (windowId: number, state: string | undefined): Promise<void> => {
    await ensureHydrated();
    if (isBoundsSuppressed(windowId)) return;
    if (state !== 'maximized' && state !== 'normal') return;

    if (state === 'normal' && stateByWindow.get(windowId) === 'maximized') {
      // On Windows, manual F11 from maximized can emit a transient `normal` bounds event
      // just before entering `fullscreen`; confirm it stays `normal` before overwriting.
      await delay(UNMAXIMIZE_CONFIRM_DELAY_MS);
      if (isBoundsSuppressed(windowId)) return;
      const current = await getWindow(windowId);
      if (current?.state !== 'normal') return;
    }

    if (stateByWindow.get(windowId) === state) return;
    stateByWindow.set(windowId, state);
    await persistStates();
  };

  const clearWindow = async (windowId: number): Promise<void> => {
    await ensureHydrated();
    suppressBoundsUntil.delete(windowId);
    if (!stateByWindow.delete(windowId)) return;
    await persistStates();
  };

  const restoreMaximizedSafely = async (windowId: number): Promise<void> => {
    await updateWindowState(windowId, 'maximized');
    await delay(POST_RESTORE_CHECK_DELAY_MS);
    let after = await getWindow(windowId);

    if (after?.state === 'fullscreen' || after?.state === 'locked-fullscreen') {
      // Some OS window managers ignore direct fullscreen -> maximized until un-fullscreened first.
      await updateWindowState(windowId, 'normal');
      await delay(POST_RESTORE_CHECK_DELAY_MS);
      await updateWindowState(windowId, 'maximized');
      return;
    }

    if (after?.state !== 'maximized') {
      // Chromium can exit fullscreen into an intermediate `normal` state; re-apply maximize.
      await updateWindowState(windowId, 'maximized');
      await delay(POST_RESTORE_CHECK_DELAY_MS);
      after = await getWindow(windowId);
      if (after?.state !== 'maximized') {
        await updateWindowState(windowId, 'maximized');
      }
    }
  };

  const toggleFullscreen = async (windowId: number): Promise<void> => {
    await ensureHydrated();
    const win = await getWindow(windowId);
    if (!win) return;

    inFlightTransitions.add(windowId);
    try {
      if (win.state === 'fullscreen' || win.state === 'locked-fullscreen') {
        const targetState: RestorableWindowState = stateByWindow.get(windowId) ?? 'normal';
        if (targetState === 'maximized') {
          await restoreMaximizedSafely(windowId);
        } else {
          await updateWindowState(windowId, 'normal');
        }
        stateByWindow.set(windowId, targetState);
        await persistStates();
        return;
      }

      const previousState: RestorableWindowState =
        win.state === 'maximized' ? 'maximized' : 'normal';
      stateByWindow.set(windowId, previousState);
      await persistStates();
      await updateWindowState(windowId, 'fullscreen');
    } finally {
      suppressBoundsUntil.set(windowId, now() + TRANSITION_GUARD_MS);
      inFlightTransitions.delete(windowId);
    }
  };

  return {
    recordWindowState,
    clearWindow,
    toggleFullscreen,
  };
}
