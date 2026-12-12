import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatActionHudLabel } from '../shared/actions';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import { attachGestureController } from './gesture-controller';

function traceRightUp(target: EventTarget): void {
  target.dispatchEvent(
    new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
  );
  window.dispatchEvent(
    new MouseEvent('mousemove', { buttons: 2, clientX: 260, clientY: 200 }),
  );
  window.dispatchEvent(
    new MouseEvent('mousemove', { buttons: 2, clientX: 260, clientY: 140 }),
  );
  window.dispatchEvent(
    new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 260, clientY: 140 }),
  );
}

describe('attachGestureController', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    document.body.innerHTML = '';
  });

  it('completes first gesture even when an autofocused input blurs during right-mousedown', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });
    cleanup = controller.teardown;

    const searchInput = document.createElement('input');
    document.body.appendChild(searchInput);
    searchInput.focus();

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    // Browser blurs autofocused search input after right-mousedown outside it; blur does not bubble
    searchInput.dispatchEvent(new FocusEvent('blur', { bubbles: false }));

    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 260, clientY: 140 }),
    );

    expect(onAction).toHaveBeenCalledWith('newTab', undefined);
  });

  it('cancels an active gesture when the browser window itself blurs', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 260, clientY: 200 }),
    );

    expect(onAction).not.toHaveBeenCalled();
  });

  it('stops handling gestures after teardown', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });

    controller.teardown();
    traceRightUp(document.body);

    expect(onAction).not.toHaveBeenCalled();
  });

  it('self-tears down immediately when extension context is invalidated', () => {
    const onAction = vi.fn();
    let valid = true;

    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      isContextValid: () => valid,
      onAction,
    });
    cleanup = controller.teardown;

    valid = false;
    traceRightUp(document.body);

    expect(onAction).not.toHaveBeenCalled();
  });

  it('switches tabs with wheel gestures while holding right-click when enabled', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, wheelGestures: true },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );

    const wheelUp = new WheelEvent('wheel', { deltaY: -100, cancelable: true });
    const wheelDown = new WheelEvent('wheel', { deltaY: 100, cancelable: true });
    window.dispatchEvent(wheelUp);
    window.dispatchEvent(wheelDown);

    expect(wheelUp.defaultPrevented).toBe(true);
    expect(wheelDown.defaultPrevented).toBe(true);
    expect(onAction).toHaveBeenNthCalledWith(1, 'previousTab');
    expect(onAction).toHaveBeenNthCalledWith(2, 'nextTab');

    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const contextMenuEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    window.dispatchEvent(contextMenuEvent);
    expect(contextMenuEvent.defaultPrevented).toBe(true);
  });

  it('ignores wheel events when wheelGestures is disabled', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, wheelGestures: false },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true }));
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );

    expect(onAction).not.toHaveBeenCalled();
  });

  it('resolves link override and formats link host in HUD labels', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });
    cleanup = controller.teardown;

    const link = document.createElement('a');
    link.href = 'https://www.github.com/mtsgsr/trailcast';
    document.body.appendChild(link);

    traceRightUp(link);

    expect(onAction).toHaveBeenCalledWith(
      'openLinkInBackground',
      'https://www.github.com/mtsgsr/trailcast',
    );
    expect(formatActionHudLabel('openLinkInBackground', 'github.com')).toBe(
      'Open Link in Background Tab · github.com',
    );
    expect(formatActionHudLabel('closeTab', 'github.com')).toBe('Close Tab');
  });
});
