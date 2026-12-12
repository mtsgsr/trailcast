import { describe, expect, it, vi } from 'vitest';
import {
  createWindowFullscreenController,
  type RestorableWindowState,
} from './window-fullscreen';

function createMockWindowEnv(
  initialState: string,
  options: {
    dropMaximizedOnceToNormal?: boolean;
    keepFullscreenOnDirectMaximized?: boolean;
    onStateChange?: (state: string) => void;
  } = {},
) {
  let state = initialState;
  let droppedOnce = false;
  const updates: string[] = [];

  const getWindow = vi.fn(async () => ({ id: 7, state }));
  const updateWindowState = vi.fn(
    async (_id: number, nextState: 'normal' | 'maximized' | 'fullscreen') => {
      updates.push(nextState);
      if (
        options.dropMaximizedOnceToNormal &&
        state === 'fullscreen' &&
        nextState === 'maximized' &&
        !droppedOnce
      ) {
        droppedOnce = true;
        state = 'normal';
        return;
      }
      if (
        options.keepFullscreenOnDirectMaximized &&
        state === 'fullscreen' &&
        nextState === 'maximized'
      ) {
        return;
      }
      state = nextState;
      options.onStateChange?.(state);
    },
  );

  return {
    getState: () => state,
    setState: (next: string) => {
      state = next;
    },
    updates,
    getWindow,
    updateWindowState,
  };
}

describe('createWindowFullscreenController', () => {
  it('restores maximized state when exiting fullscreen that started maximized', async () => {
    const env = createMockWindowEnv('maximized');
    const controller = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      delay: async () => {},
    });

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('fullscreen');

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('maximized');
    expect(env.updates).toEqual(['fullscreen', 'maximized']);
  });

  it('restores normal state when exiting fullscreen that started normal', async () => {
    const env = createMockWindowEnv('normal');
    const controller = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      delay: async () => {},
    });

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('fullscreen');

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('normal');
    expect(env.updates).toEqual(['fullscreen', 'normal']);
  });

  it('re-applies maximized when OS exits fullscreen into normal instead of maximized', async () => {
    const env = createMockWindowEnv('maximized', { dropMaximizedOnceToNormal: true });
    const controller = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      delay: async () => {},
    });

    await controller.toggleFullscreen(7);
    await controller.toggleFullscreen(7);

    expect(env.getState()).toBe('maximized');
    expect(env.updates).toEqual(['fullscreen', 'maximized', 'maximized']);
  });

  it('steps through normal then maximized when OS stays fullscreen on direct maximized update', async () => {
    const env = createMockWindowEnv('maximized', { keepFullscreenOnDirectMaximized: true });
    const controller = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      delay: async () => {},
    });

    await controller.toggleFullscreen(7);
    await controller.toggleFullscreen(7);

    expect(env.getState()).toBe('maximized');
    expect(env.updates).toEqual(['fullscreen', 'maximized', 'normal', 'maximized']);
  });

  it('ignores transient onBoundsChanged(normal) events fired during maximized -> fullscreen toggle', async () => {
    let clock = 1000;
    let controller!: ReturnType<typeof createWindowFullscreenController>;
    const env = createMockWindowEnv('maximized', {
      onStateChange: (nextState) => {
        if (nextState === 'fullscreen') {
          // Simulate Windows emitting a transient `normal` bounds event while entering fullscreen
          void controller.recordWindowState(7, 'normal');
        }
      },
    });

    controller = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      delay: async () => {},
      now: () => clock,
    });

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('fullscreen');

    // Late OS bounds event right after toggle completes is also suppressed
    clock += 200;
    await controller.recordWindowState(7, 'normal');

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('maximized');
  });

  it('preserves maximized when external F11 fires a transient normal event before settling in fullscreen', async () => {
    const env = createMockWindowEnv('maximized');
    const controller = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      delay: async () => {
        // By the time confirmation delay completes, Windows has finished entering fullscreen
        env.setState('fullscreen');
      },
    });

    await controller.recordWindowState(7, 'maximized');
    await controller.recordWindowState(7, 'normal');

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('maximized');
  });

  it('updates saved state to normal when the window genuinely un-maximizes and stays normal', async () => {
    const env = createMockWindowEnv('maximized');
    const controller = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      delay: async () => {
        env.setState('normal');
      },
    });

    await controller.recordWindowState(7, 'maximized');
    await controller.recordWindowState(7, 'normal');

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('fullscreen');

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('normal');
  });

  it('restores maximized across a restarted background controller using stored session state', async () => {
    let persisted: Record<string, RestorableWindowState> = {};
    const env = createMockWindowEnv('maximized');

    const firstInstance = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      loadStoredStates: async () => persisted,
      saveStoredStates: async (states) => {
        persisted = states;
      },
      delay: async () => {},
    });

    await firstInstance.toggleFullscreen(7);
    expect(env.getState()).toBe('fullscreen');

    const restartedInstance = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      loadStoredStates: async () => persisted,
      saveStoredStates: async (states) => {
        persisted = states;
      },
      delay: async () => {},
    });

    await restartedInstance.toggleFullscreen(7);
    expect(env.getState()).toBe('maximized');
  });

  it('clears stored window state when a window closes', async () => {
    const env = createMockWindowEnv('maximized');
    const controller = createWindowFullscreenController({
      getWindow: env.getWindow,
      updateWindowState: env.updateWindowState,
      delay: async () => {},
    });

    await controller.recordWindowState(7, 'maximized');
    await controller.clearWindow(7);
    await env.updateWindowState(7, 'fullscreen');

    await controller.toggleFullscreen(7);
    expect(env.getState()).toBe('normal');
  });
});
