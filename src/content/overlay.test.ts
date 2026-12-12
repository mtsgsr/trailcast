import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import { createHudTrailSvg, GestureOverlay } from './overlay';

const originalShowPopover = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'showPopover',
);
const originalHidePopover = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'hidePopover',
);

describe('GestureOverlay', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: null,
    });
    if (originalShowPopover) {
      Object.defineProperty(HTMLElement.prototype, 'showPopover', originalShowPopover);
    } else {
      delete (HTMLElement.prototype as { showPopover?: unknown }).showPopover;
    }
    if (originalHidePopover) {
      Object.defineProperty(HTMLElement.prototype, 'hidePopover', originalHidePopover);
    } else {
      delete (HTMLElement.prototype as { hidePopover?: unknown }).hidePopover;
    }
    document.querySelectorAll('[data-trailcast-overlay="true"]').forEach((node) => node.remove());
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

  it('promotes overlay to the Top Layer via popover="manual" when document.fullscreenElement is active', () => {
    const video = document.createElement('video');
    document.body.appendChild(video);
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: video,
    });

    const showPopover = vi.fn();
    const hidePopover = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      configurable: true,
      value: showPopover,
    });
    Object.defineProperty(HTMLElement.prototype, 'hidePopover', {
      configurable: true,
      value: hidePopover,
    });

    const overlay = new GestureOverlay();
    overlay.start(150, 150, DEFAULT_SETTINGS.trail);

    const host = document.documentElement.querySelector(
      '[data-trailcast-overlay="true"]',
    ) as HTMLElement | null;
    expect(host).not.toBeNull();
    expect(host?.getAttribute('popover')).toBe('manual');
    expect(host?.style.background).toBe('transparent');
    expect(host?.style.borderWidth === '0px' || host?.style.border === '0px' || host?.style.border === '').toBe(true);
    expect(showPopover).toHaveBeenCalledTimes(1);

    overlay.destroy();
    expect(hidePopover).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(0);
    video.remove();
  });

  it('falls back to mounting inside a container fullscreen element (and documentElement for video) when showPopover is unavailable', () => {
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      configurable: true,
      value: undefined,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: container,
    });

    const overlay = new GestureOverlay();
    overlay.start(100, 100, DEFAULT_SETTINGS.trail);

    const containerOverlay = container.querySelector('[data-trailcast-overlay="true"]');
    expect(containerOverlay).not.toBeNull();
    expect(containerOverlay?.hasAttribute('popover')).toBe(false);
    overlay.destroy();
    container.remove();

    const video = document.createElement('video');
    document.body.appendChild(video);
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: video,
    });

    overlay.start(100, 100, DEFAULT_SETTINGS.trail);
    expect(video.querySelector('[data-trailcast-overlay="true"]')).toBeNull();
    expect(document.documentElement.querySelector('[data-trailcast-overlay="true"]')).not.toBeNull();
    overlay.destroy();
    video.remove();
  });

  it('does not use popover when not in fullscreen', () => {
    const showPopover = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      configurable: true,
      value: showPopover,
    });

    const overlay = new GestureOverlay();
    overlay.start(100, 100, DEFAULT_SETTINGS.trail);

    const host = document.documentElement.querySelector('[data-trailcast-overlay="true"]');
    expect(host).not.toBeNull();
    expect(host?.hasAttribute('popover')).toBe(false);
    expect(showPopover).not.toHaveBeenCalled();

    overlay.destroy();
  });

  it('renders mini trail SVG for gesture sequences on the HUD and skips SVG for text badges', () => {
    const svg = createHudTrailSvg('↓ →', '#E11D48', 36);
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('width')).toBe('36');
    expect(svg?.getAttribute('height')).toBe('36');

    const circle = svg?.querySelector('circle');
    expect(circle?.getAttribute('fill')).toBe('#E11D48');
    expect(circle?.getAttribute('class')).toBe('tc-trail-dot');

    const paths = svg?.querySelectorAll('path');
    expect(paths).toHaveLength(2);
    expect(paths?.[0]?.getAttribute('stroke')).toBe('#ffffff');
    expect(paths?.[0]?.getAttribute('pathLength')).toBe('1');
    expect(paths?.[0]?.getAttribute('class')).toBe('tc-trail-stroke');
    expect(paths?.[1]?.getAttribute('stroke')).toBe('#ffffff');
    expect(paths?.[1]?.getAttribute('class')).toBe('tc-trail-head');
    expect(paths?.[1]?.style.getPropertyValue('--tc-head-x')).toBe('-17px');
    expect(paths?.[1]?.style.getPropertyValue('--tc-head-y')).toBe('0px');

    expect(createHudTrailSvg('Paused', '#E11D48', 22)).toBeNull();
    expect(createHudTrailSvg('×', '#E11D48', 22)).toBeNull();
  });

  it('keeps start dot and arrowhead static without respawning when extending an active gesture', () => {
    const svg = createHudTrailSvg('↓ →', '#E11D48', 36, false);
    expect(svg).not.toBeNull();

    const circle = svg?.querySelector('circle');
    expect(circle?.getAttribute('class')).toBeNull();

    const paths = svg?.querySelectorAll('path');
    expect(paths).toHaveLength(2);
    expect(paths?.[0]?.getAttribute('class')).toBe('tc-trail-stroke');
    expect(paths?.[0]?.getAttribute('pathLength')).toBe('1');
    expect(paths?.[0]?.style.getPropertyValue('--tc-draw-from')).toBe('0.5');
    expect(paths?.[1]?.getAttribute('class')).toBe('tc-trail-head-slide');
    expect(paths?.[1]?.style.getPropertyValue('--tc-head-x')).toBe('-17px');
    expect(paths?.[1]?.style.getPropertyValue('--tc-head-y')).toBe('0px');
  });
});
