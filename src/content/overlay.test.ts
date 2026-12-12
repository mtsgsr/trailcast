import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import { GestureOverlay } from './overlay';

describe('GestureOverlay', () => {
  afterEach(() => {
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
});
