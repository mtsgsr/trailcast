import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import { GestureOverlay } from './overlay';

describe('GestureOverlay', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.documentElement
      .querySelectorAll('[data-trailcast-overlay="true"]')
      .forEach((node) => node.remove());
  });

  it('removes any stale Trailcast overlay left on the page before mounting a new one', () => {
    const staleHost = document.createElement('div');
    staleHost.setAttribute('data-trailcast-overlay', 'true');
    document.documentElement.appendChild(staleHost);

    const overlay = new GestureOverlay();
    overlay.start(100, 100, DEFAULT_SETTINGS.trail);

    const overlays = document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]');
    expect(overlays).toHaveLength(1);
    expect(overlays[0]).not.toBe(staleHost);

    overlay.destroy();
    expect(document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(
      0,
    );
  });

  it('mounts and destroys cleanly in center HUD mode', () => {
    const overlay = new GestureOverlay();
    overlay.start(250, 250, { ...DEFAULT_SETTINGS.trail, hudPosition: 'center' });
    overlay.updateHud('↓ →', 'Close Tab');

    expect(document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(
      1,
    );

    overlay.destroy();
    expect(document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(
      0,
    );
  });

  it('flashes a HUD notice and cleans it up after hold and fade timers', () => {
    vi.useFakeTimers();
    const overlay = new GestureOverlay();

    overlay.flashHud('↗', 'Open Link · github.com', { ...DEFAULT_SETTINGS.trail, showHud: true });
    expect(document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(
      1,
    );

    vi.advanceTimersByTime(700);
    expect(document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(
      0,
    );

    overlay.flashHud('↗', 'Hidden notice', { ...DEFAULT_SETTINGS.trail, showHud: false });
    expect(document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(
      0,
    );
  });
});
