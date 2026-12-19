import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatActionHudLabel } from '../shared/actions';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import { attachGestureController } from './gesture-controller';
import { GestureOverlay } from './overlay';

function createPointerEvent(
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  init: MouseEventInit & { pointerType?: string } = {},
): MouseEvent {
  const { pointerType = 'mouse', ...mouseInit } = init;
  const event = new MouseEvent(type, mouseInit);
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  return event;
}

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
    vi.restoreAllMocks();
    vi.useRealTimers();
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
    vi.useFakeTimers();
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
    window.dispatchEvent(wheelUp);
    vi.advanceTimersByTime(200);
    const wheelDown = new WheelEvent('wheel', { deltaY: 100, cancelable: true });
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

  it('suppresses contextmenu after rocker gesture even if right button is held longer than 250ms', () => {
    vi.useFakeTimers();
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, rockerGestures: true },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 0, buttons: 3, clientX: 200, clientY: 200, bubbles: true }),
    );
    expect(onAction).toHaveBeenCalledWith('historyBack');

    vi.advanceTimersByTime(500);

    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const contextMenuEvent = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(contextMenuEvent);
    expect(contextMenuEvent.defaultPrevented).toBe(true);
  });

  it('suppresses orphaned right-release contextmenu without blocking normal right-click or keyboard menu', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, rockerGestures: true },
      onAction,
    });
    cleanup = controller.teardown;

    // Cross-page right-release: contextmenu fires with button: 2 and no prior mousedown on this tab
    const orphanedMenu = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(orphanedMenu);
    expect(orphanedMenu.defaultPrevented).toBe(true);

    // Keyboard menu key (button: 0) must still open normally
    const keyboardMenu = new MouseEvent('contextmenu', {
      button: 0,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(keyboardMenu);
    expect(keyboardMenu.defaultPrevented).toBe(false);

    // Normal right-click (mousedown -> mouseup -> contextmenu) must still open normally
    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const normalMenu = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(normalMenu);
    expect(normalMenu.defaultPrevented).toBe(false);
  });

  it('continues switching tabs on wheel ticks when a newly focused tab never saw mousedown', () => {
    vi.useFakeTimers();
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, wheelGestures: true },
      onAction,
    });
    cleanup = controller.teardown;

    // Newly activated tab receives wheel ticks while right button is already held (buttons: 2)
    const tick1 = new WheelEvent('wheel', { deltaY: 100, buttons: 2, cancelable: true });
    window.dispatchEvent(tick1);
    vi.advanceTimersByTime(200);
    const tick2 = new WheelEvent('wheel', { deltaY: 100, buttons: 2, cancelable: true });
    window.dispatchEvent(tick2);

    expect(tick1.defaultPrevented).toBe(true);
    expect(tick2.defaultPrevented).toBe(true);
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onAction).toHaveBeenNthCalledWith(1, 'nextTab');
    expect(onAction).toHaveBeenNthCalledWith(2, 'nextTab');

    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const releaseMenu = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(releaseMenu);
    expect(releaseMenu.defaultPrevented).toBe(true);

    // Normal scrolling without right button held must not trigger tab switch
    const normalScroll = new WheelEvent('wheel', { deltaY: 100, buttons: 0, cancelable: true });
    window.dispatchEvent(normalScroll);
    expect(normalScroll.defaultPrevented).toBe(false);
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it('accumulates small smooth-scroll deltas and enforces a cooldown between tab switches', () => {
    vi.useFakeTimers();
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, wheelGestures: true },
      onAction,
    });
    cleanup = controller.teardown;

    // Four 25px smooth-scroll events accumulate to 100px -> 1 tab switch (normal preset)
    const s1 = new WheelEvent('wheel', { deltaY: 25, buttons: 2, cancelable: true });
    const s2 = new WheelEvent('wheel', { deltaY: 25, buttons: 2, cancelable: true });
    const s3 = new WheelEvent('wheel', { deltaY: 25, buttons: 2, cancelable: true });
    const s4 = new WheelEvent('wheel', { deltaY: 25, buttons: 2, cancelable: true });
    window.dispatchEvent(s1);
    window.dispatchEvent(s2);
    window.dispatchEvent(s3);
    expect(onAction).not.toHaveBeenCalled();

    window.dispatchEvent(s4);
    expect(s1.defaultPrevented).toBe(true);
    expect(s2.defaultPrevented).toBe(true);
    expect(s3.defaultPrevented).toBe(true);
    expect(s4.defaultPrevented).toBe(true);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenNthCalledWith(1, 'nextTab');

    // Burst 50ms later is absorbed by the 110ms cooldown
    vi.advanceTimersByTime(50);
    const burst = new WheelEvent('wheel', { deltaY: 100, buttons: 2, cancelable: true });
    window.dispatchEvent(burst);
    expect(burst.defaultPrevented).toBe(true);
    expect(onAction).toHaveBeenCalledTimes(1);

    // After cooldown expires (120ms >= 110ms), next scroll switches again
    vi.advanceTimersByTime(70);
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, buttons: 2, cancelable: true }));
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onAction).toHaveBeenNthCalledWith(2, 'nextTab');
  });

  it('allows repeated left clicks while holding right-click to keep going back', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, rockerGestures: true },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );

    for (let i = 0; i < 3; i++) {
      document.body.dispatchEvent(
        new MouseEvent('mousedown', { button: 0, buttons: 3, clientX: 200, clientY: 200, bubbles: true }),
      );
      window.dispatchEvent(
        new MouseEvent('mouseup', { button: 0, buttons: 2, clientX: 200, clientY: 200 }),
      );
      const suppressedClick = new MouseEvent('click', { button: 0, bubbles: true, cancelable: true });
      window.dispatchEvent(suppressedClick);
      expect(suppressedClick.defaultPrevented).toBe(true);
    }

    expect(onAction).toHaveBeenCalledTimes(3);
    expect(onAction).toHaveBeenNthCalledWith(1, 'historyBack');
    expect(onAction).toHaveBeenNthCalledWith(2, 'historyBack');
    expect(onAction).toHaveBeenNthCalledWith(3, 'historyBack');

    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const releaseMenu = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(releaseMenu);
    expect(releaseMenu.defaultPrevented).toBe(true);

    // Simulate landing on a destination page while right-click is still held: left-click still fires Back
    const onPageAction = vi.fn();
    const destController = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, rockerGestures: true },
      onAction: onPageAction,
    });
    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 0, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    expect(onPageAction).toHaveBeenCalledWith('historyBack');
    destController.teardown();
  });

  it('allows repeated right clicks while holding left-click to keep going forward', () => {
    vi.useFakeTimers();
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, rockerGestures: true },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 0, buttons: 1, clientX: 200, clientY: 200, bubbles: true }),
    );

    for (let i = 0; i < 2; i++) {
      document.body.dispatchEvent(
        new MouseEvent('mousedown', { button: 2, buttons: 3, clientX: 200, clientY: 200, bubbles: true }),
      );
      window.dispatchEvent(
        new MouseEvent('mouseup', { button: 2, buttons: 1, clientX: 200, clientY: 200 }),
      );
      const menu = new MouseEvent('contextmenu', {
        button: 2,
        bubbles: true,
        cancelable: true,
      });
      window.dispatchEvent(menu);
      expect(menu.defaultPrevented).toBe(true);
      vi.advanceTimersByTime(400);
    }

    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onAction).toHaveBeenNthCalledWith(1, 'historyForward');
    expect(onAction).toHaveBeenNthCalledWith(2, 'historyForward');

    // Final release of left button must still suppress the stray click
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 0, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const finalClick = new MouseEvent('click', { button: 0, bubbles: true, cancelable: true });
    window.dispatchEvent(finalClick);
    expect(finalClick.defaultPrevented).toBe(true);
  });

  it('bypasses gesture tracking and keeps context menu enabled when Shift is held', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      new MouseEvent('mousedown', {
        button: 2,
        buttons: 2,
        shiftKey: true,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, shiftKey: true, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, shiftKey: true, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, shiftKey: true, clientX: 260, clientY: 140 }),
    );

    const contextMenuEvent = new MouseEvent('contextmenu', {
      button: 2,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(contextMenuEvent);

    expect(onAction).not.toHaveBeenCalled();
    expect(contextMenuEvent.defaultPrevented).toBe(false);
  });

  it('inherits top-page domain exclusions inside subframes', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        excludedDomains: ['canvas-app.example'],
      },
      getTopPageUrl: () => 'https://canvas-app.example/board',
      onAction,
    });
    cleanup = controller.teardown;

    traceRightUp(document.body);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('skips tiny subframes below 120px and runs in larger subframes', () => {
    const onSmallAction = vi.fn();
    const smallController = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      isSubframe: () => true,
      getViewportSize: () => ({ width: 80, height: 80 }),
      onAction: onSmallAction,
    });
    traceRightUp(document.body);
    smallController.teardown();
    expect(onSmallAction).not.toHaveBeenCalled();

    const onLargeAction = vi.fn();
    const largeController = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      isSubframe: () => true,
      getViewportSize: () => ({ width: 640, height: 360 }),
      onAction: onLargeAction,
    });
    cleanup = largeController.teardown;
    traceRightUp(document.body);
    expect(onLargeAction).toHaveBeenCalledWith('newTab', undefined);
  });

  it('inverts wheel tab-switching direction when invertWheelDirection is enabled', () => {
    vi.useFakeTimers();
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        wheelGestures: true,
        invertWheelDirection: true,
      },
      onAction,
    });
    cleanup = controller.teardown;

    window.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, buttons: 2, cancelable: true }));
    vi.advanceTimersByTime(200);
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, buttons: 2, cancelable: true }));

    expect(onAction).toHaveBeenNthCalledWith(1, 'nextTab');
    expect(onAction).toHaveBeenNthCalledWith(2, 'previousTab');
  });

  it('never intercepts right-click or contextmenu on excluded domains even with rocker and wheel enabled', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        rockerGestures: true,
        wheelGestures: true,
        excludedDomains: ['localhost'],
      },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const menuEvent = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(menuEvent);

    expect(onAction).not.toHaveBeenCalled();
    expect(menuEvent.defaultPrevented).toBe(false);
  });

  it('supports configurable bypass modifiers (alt, ctrl, none) across strokes and rockers', () => {
    const onAltAction = vi.fn();
    const altController = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        rockerGestures: true,
        bypassModifier: 'alt',
      },
      onAction: onAltAction,
    });

    document.body.dispatchEvent(
      new MouseEvent('mousedown', {
        button: 2,
        buttons: 2,
        altKey: true,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    document.body.dispatchEvent(
      new MouseEvent('mousedown', {
        button: 0,
        buttons: 3,
        altKey: true,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    const altMenu = new MouseEvent('contextmenu', {
      button: 2,
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(altMenu);
    altController.teardown();

    expect(onAltAction).not.toHaveBeenCalled();
    expect(altMenu.defaultPrevented).toBe(false);

    const onCtrlAction = vi.fn();
    const ctrlController = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        bypassModifier: 'ctrl',
      },
      onAction: onCtrlAction,
    });
    document.body.dispatchEvent(
      new MouseEvent('mousedown', {
        button: 2,
        buttons: 2,
        ctrlKey: true,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, ctrlKey: true, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, ctrlKey: true, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, ctrlKey: true, clientX: 260, clientY: 140 }),
    );
    ctrlController.teardown();
    expect(onCtrlAction).not.toHaveBeenCalled();

    const onNoneAction = vi.fn();
    const noneController = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        bypassModifier: 'none',
      },
      onAction: onNoneAction,
    });
    cleanup = noneController.teardown;
    document.body.dispatchEvent(
      new MouseEvent('mousedown', {
        button: 2,
        buttons: 2,
        shiftKey: true,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, shiftKey: true, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, shiftKey: true, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, shiftKey: true, clientX: 260, clientY: 140 }),
    );
    expect(onNoneAction).toHaveBeenCalledWith('newTab', undefined);
  });

  it('tracks pointer-only strokes when a canvas calls preventDefault on pointerdown', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });
    cleanup = controller.teardown;

    const canvas = document.createElement('canvas');
    canvas.addEventListener('pointerdown', (event) => event.preventDefault());
    document.body.appendChild(canvas);

    canvas.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 2,
        buttons: 2,
        clientX: 200,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 260, clientY: 140 }),
    );

    const contextMenuEvent = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(contextMenuEvent);

    expect(onAction).toHaveBeenCalledWith('newTab', undefined);
    expect(contextMenuEvent.defaultPrevented).toBe(true);
  });

  it('preserves site contextmenu on plain right-click when canvas calls preventDefault on pointerdown', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });
    cleanup = controller.teardown;

    const canvas = document.createElement('canvas');
    canvas.addEventListener('pointerdown', (event) => event.preventDefault());
    document.body.appendChild(canvas);

    canvas.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 2,
        buttons: 2,
        clientX: 200,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );

    const contextMenuEvent = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(contextMenuEvent);

    expect(onAction).not.toHaveBeenCalled();
    expect(contextMenuEvent.defaultPrevented).toBe(false);
  });

  it('does not double-fire or trip double-right-click when both pointer and compatibility mouse events fire', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });

    document.body.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 2,
        buttons: 2,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      new MouseEvent('mousemove', { buttons: 2, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 260, clientY: 140 }),
    );
    controller.teardown();

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith('newTab', undefined);

    const doubleClickController = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, doubleRightClickContextMenu: true },
      onAction: vi.fn(),
    });
    cleanup = doubleClickController.teardown;

    document.body.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 2,
        buttons: 2,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );
    window.dispatchEvent(
      new MouseEvent('mouseup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const contextMenuEvent = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(contextMenuEvent);

    expect(contextMenuEvent.defaultPrevented).toBe(true);
  });

  it('ignores non-mouse pointer types such as pen and touch', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });
    cleanup = controller.teardown;

    for (const pointerType of ['pen', 'touch']) {
      document.body.dispatchEvent(
        createPointerEvent('pointerdown', {
          pointerType,
          button: 2,
          buttons: 2,
          clientX: 200,
          clientY: 200,
          bubbles: true,
        }),
      );
      window.dispatchEvent(
        createPointerEvent('pointermove', { pointerType, buttons: 2, clientX: 260, clientY: 200 }),
      );
      window.dispatchEvent(
        createPointerEvent('pointermove', { pointerType, buttons: 2, clientX: 260, clientY: 140 }),
      );
      window.dispatchEvent(
        createPointerEvent('pointerup', {
          pointerType,
          button: 2,
          buttons: 0,
          clientX: 260,
          clientY: 140,
        }),
      );
    }

    expect(onAction).not.toHaveBeenCalled();
  });

  it('supports pointer-only repeated rocker gestures without double-firing on compatibility mousedown', () => {
    vi.useFakeTimers();
    const onBackAction = vi.fn();
    const backController = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, rockerGestures: true },
      onAction: onBackAction,
    });

    document.body.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 2,
        buttons: 2,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    // Chorded click arrives as pointermove(buttons: 3); even if compatibility mousedown fires, Back runs once
    window.dispatchEvent(
      createPointerEvent('pointermove', { button: 0, buttons: 3, clientX: 200, clientY: 200 }),
    );
    document.body.dispatchEvent(
      new MouseEvent('mousedown', { button: 0, buttons: 3, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { button: 0, buttons: 2, clientX: 200, clientY: 200 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { button: 0, buttons: 3, clientX: 200, clientY: 200 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );

    const backMenu = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(backMenu);
    backController.teardown();

    expect(onBackAction).toHaveBeenCalledTimes(2);
    expect(onBackAction).toHaveBeenNthCalledWith(1, 'historyBack');
    expect(onBackAction).toHaveBeenNthCalledWith(2, 'historyBack');
    expect(backMenu.defaultPrevented).toBe(true);

    const onForwardAction = vi.fn();
    const forwardController = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, rockerGestures: true },
      onAction: onForwardAction,
    });
    cleanup = forwardController.teardown;

    document.body.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 0,
        buttons: 1,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );

    for (let i = 0; i < 2; i++) {
      window.dispatchEvent(
        createPointerEvent('pointermove', { button: 2, buttons: 3, clientX: 200, clientY: 200 }),
      );
      window.dispatchEvent(
        createPointerEvent('pointermove', { button: 2, buttons: 1, clientX: 200, clientY: 200 }),
      );
      const forwardMenu = new MouseEvent('contextmenu', {
        button: 2,
        bubbles: true,
        cancelable: true,
      });
      window.dispatchEvent(forwardMenu);
      expect(forwardMenu.defaultPrevented).toBe(true);
      vi.advanceTimersByTime(400);
    }

    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 0, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const finalClick = new MouseEvent('click', { button: 0, bubbles: true, cancelable: true });
    window.dispatchEvent(finalClick);

    expect(onForwardAction).toHaveBeenCalledTimes(2);
    expect(onForwardAction).toHaveBeenNthCalledWith(1, 'historyForward');
    expect(onForwardAction).toHaveBeenNthCalledWith(2, 'historyForward');
    expect(finalClick.defaultPrevented).toBe(true);
  });

  it('blocks canvas pointer and mouse drag events while Trailcast tracks a right-drag gesture', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction,
    });
    cleanup = controller.teardown;

    const canvas = document.createElement('canvas');
    const onPointerDown = vi.fn();
    const onMouseDown = vi.fn();
    const onPointerMove = vi.fn();
    const onMouseMove = vi.fn();
    const onPointerUp = vi.fn();
    const onMouseUp = vi.fn();
    const onContextMenu = vi.fn();
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('contextmenu', onContextMenu);
    document.body.appendChild(canvas);

    canvas.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 2,
        buttons: 2,
        clientX: 200,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    );
    canvas.dispatchEvent(
      new MouseEvent('mousedown', {
        button: 2,
        buttons: 2,
        clientX: 200,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointermove', {
        buttons: 2,
        clientX: 260,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    );
    canvas.dispatchEvent(
      new MouseEvent('mousemove', {
        buttons: 2,
        clientX: 260,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointermove', {
        buttons: 2,
        clientX: 260,
        clientY: 140,
        bubbles: true,
        cancelable: true,
      }),
    );
    canvas.dispatchEvent(
      new MouseEvent('mousemove', {
        buttons: 2,
        clientX: 260,
        clientY: 140,
        bubbles: true,
        cancelable: true,
      }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointerup', {
        button: 2,
        buttons: 0,
        clientX: 260,
        clientY: 140,
        bubbles: true,
        cancelable: true,
      }),
    );
    canvas.dispatchEvent(
      new MouseEvent('mouseup', {
        button: 2,
        buttons: 0,
        clientX: 260,
        clientY: 140,
        bubbles: true,
        cancelable: true,
      }),
    );
    const contextMenuEvent = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    canvas.dispatchEvent(contextMenuEvent);

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith('newTab', undefined);
    expect(contextMenuEvent.defaultPrevented).toBe(true);
    expect(onPointerDown).not.toHaveBeenCalled();
    expect(onMouseDown).not.toHaveBeenCalled();
    expect(onPointerMove).not.toHaveBeenCalled();
    expect(onMouseMove).not.toHaveBeenCalled();
    expect(onPointerUp).not.toHaveBeenCalled();
    expect(onMouseUp).not.toHaveBeenCalled();
    expect(onContextMenu).not.toHaveBeenCalled();
  });

  it('allows normal left-drag and bypass-modifier right-drag events to reach the canvas untouched', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, rockerGestures: true },
      onAction,
    });
    cleanup = controller.teardown;

    const canvas = document.createElement('canvas');
    const onPointerDown = vi.fn();
    const onMouseDown = vi.fn();
    const onPointerMove = vi.fn();
    const onPointerUp = vi.fn();
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    document.body.appendChild(canvas);

    canvas.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 0,
        buttons: 1,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    canvas.dispatchEvent(
      new MouseEvent('mousedown', {
        button: 0,
        buttons: 1,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointermove', {
        buttons: 1,
        clientX: 260,
        clientY: 200,
        bubbles: true,
      }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointerup', {
        button: 0,
        buttons: 0,
        clientX: 260,
        clientY: 200,
        bubbles: true,
      }),
    );

    expect(onPointerDown).toHaveBeenCalledTimes(1);
    expect(onMouseDown).toHaveBeenCalledTimes(1);
    expect(onPointerMove).toHaveBeenCalledTimes(1);
    expect(onPointerUp).toHaveBeenCalledTimes(1);

    vi.clearAllMocks();

    canvas.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 2,
        buttons: 2,
        shiftKey: true,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    canvas.dispatchEvent(
      new MouseEvent('mousedown', {
        button: 2,
        buttons: 2,
        shiftKey: true,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointermove', {
        buttons: 2,
        shiftKey: true,
        clientX: 260,
        clientY: 200,
        bubbles: true,
      }),
    );
    canvas.dispatchEvent(
      createPointerEvent('pointerup', {
        button: 2,
        buttons: 0,
        shiftKey: true,
        clientX: 260,
        clientY: 200,
        bubbles: true,
      }),
    );

    expect(onPointerDown).toHaveBeenCalledTimes(1);
    expect(onMouseDown).toHaveBeenCalledTimes(1);
    expect(onPointerMove).toHaveBeenCalledTimes(1);
    expect(onPointerUp).toHaveBeenCalledTimes(1);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('tracks middle-click gestures while suppressing autoscroll and preserving plain link clicks', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, triggerButton: 'middle' },
      onAction,
    });
    cleanup = controller.teardown;

    // Non-link mousedown(1) prevents default browser autoscroll and runs gesture
    document.body.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 1,
        buttons: 4,
        clientX: 200,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    );
    const nonLinkMouseDown = new MouseEvent('mousedown', {
      button: 1,
      buttons: 4,
      clientX: 200,
      clientY: 200,
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(nonLinkMouseDown);
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 4, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 4, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 1, buttons: 0, clientX: 260, clientY: 140 }),
    );

    expect(nonLinkMouseDown.defaultPrevented).toBe(true);
    expect(onAction).toHaveBeenNthCalledWith(1, 'newTab', undefined);

    // Plain middle-click on an anchor link must leave native link opening intact
    const link = document.createElement('a');
    link.href = 'https://example.com/docs';
    document.body.appendChild(link);

    link.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 1,
        buttons: 4,
        clientX: 200,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    );
    const plainLinkMouseDown = new MouseEvent('mousedown', {
      button: 1,
      buttons: 4,
      clientX: 200,
      clientY: 200,
      bubbles: true,
      cancelable: true,
    });
    link.dispatchEvent(plainLinkMouseDown);
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 1, buttons: 0, clientX: 200, clientY: 200 }),
    );
    const plainAuxClick = new MouseEvent('auxclick', {
      button: 1,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(plainAuxClick);

    expect(plainLinkMouseDown.defaultPrevented).toBe(false);
    expect(plainAuxClick.defaultPrevented).toBe(false);
    expect(onAction).toHaveBeenCalledTimes(1);

    // Dragging with middle button on a link runs link override and suppresses auxclick
    link.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 1,
        buttons: 4,
        clientX: 200,
        clientY: 200,
        bubbles: true,
        cancelable: true,
      }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 4, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 4, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 1, buttons: 0, clientX: 260, clientY: 140 }),
    );
    const gestureAuxClick = new MouseEvent('auxclick', {
      button: 1,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(gestureAuxClick);

    expect(onAction).toHaveBeenNthCalledWith(2, 'openLinkInBackground', 'https://example.com/docs');
    expect(gestureAuxClick.defaultPrevented).toBe(true);

    // Right-click stays completely native in middle-click mode
    document.body.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 2,
        buttons: 2,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 260, clientY: 200 }),
    );
    const rightMenu = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(rightMenu);

    expect(rightMenu.defaultPrevented).toBe(false);
    expect(onAction).toHaveBeenCalledTimes(2);
  });

  it('bypasses middle-click tracking when the bypass modifier is held', () => {
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, triggerButton: 'middle' },
      onAction,
    });
    cleanup = controller.teardown;

    const canvas = document.createElement('canvas');
    const onPointerDown = vi.fn();
    const onMouseDown = vi.fn();
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('mousedown', onMouseDown);
    document.body.appendChild(canvas);

    canvas.dispatchEvent(
      createPointerEvent('pointerdown', {
        button: 1,
        buttons: 4,
        shiftKey: true,
        clientX: 200,
        clientY: 200,
        bubbles: true,
      }),
    );
    const mouseDownEvent = new MouseEvent('mousedown', {
      button: 1,
      buttons: 4,
      shiftKey: true,
      clientX: 200,
      clientY: 200,
      bubbles: true,
      cancelable: true,
    });
    canvas.dispatchEvent(mouseDownEvent);
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 4, shiftKey: true, clientX: 260, clientY: 200 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 4, shiftKey: true, clientX: 260, clientY: 140 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 1, buttons: 0, shiftKey: true, clientX: 260, clientY: 140 }),
    );

    expect(onPointerDown).toHaveBeenCalledTimes(1);
    expect(onMouseDown).toHaveBeenCalledTimes(1);
    expect(mouseDownEvent.defaultPrevented).toBe(false);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('shows transient HUD notices and hides them after the hold and fade timers', () => {
    vi.useFakeTimers();
    const controller = attachGestureController({
      initialSettings: DEFAULT_SETTINGS,
      onAction: vi.fn(),
    });
    cleanup = controller.teardown;

    controller.showNotice('Paused', 'Paused on excalidraw.com');
    expect(document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(
      1,
    );

    vi.advanceTimersByTime(700);
    expect(document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(
      0,
    );

    controller.updateSettings({
      ...DEFAULT_SETTINGS,
      trail: { ...DEFAULT_SETTINGS.trail, showHud: false },
    });
    controller.showNotice('Active', 'Resumed on excalidraw.com');
    expect(document.documentElement.querySelectorAll('[data-trailcast-overlay="true"]')).toHaveLength(
      0,
    );
  });

  it('routes wheel tab switches through onWheelAction when provided', () => {
    const onAction = vi.fn();
    const onWheelAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, wheelGestures: true },
      onAction,
      onWheelAction,
    });
    cleanup = controller.teardown;

    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, buttons: 2, cancelable: true }));

    expect(onWheelAction).toHaveBeenCalledWith('nextTab');
    expect(onAction).not.toHaveBeenCalled();
  });

  it('applies wheelSpeed presets (fast vs slow) for delta threshold and cooldown', () => {
    vi.useFakeTimers();
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, wheelGestures: true, wheelSpeed: 'fast' },
      onAction,
    });
    cleanup = controller.teardown;

    // Fast preset: 80px threshold, 60ms cooldown
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 80, buttons: 2, cancelable: true }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenNthCalledWith(1, 'nextTab');

    vi.advanceTimersByTime(50);
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 80, buttons: 2, cancelable: true }));
    expect(onAction).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(15);
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 80, buttons: 2, cancelable: true }));
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onAction).toHaveBeenNthCalledWith(2, 'nextTab');

    // Slow preset: 150px threshold, 200ms cooldown
    vi.advanceTimersByTime(250);
    controller.updateSettings({ ...DEFAULT_SETTINGS, wheelGestures: true, wheelSpeed: 'slow' });

    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, buttons: 2, cancelable: true }));
    expect(onAction).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 50, buttons: 2, cancelable: true }));
    expect(onAction).toHaveBeenCalledTimes(3);
    expect(onAction).toHaveBeenNthCalledWith(3, 'nextTab');

    vi.advanceTimersByTime(150);
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 150, buttons: 2, cancelable: true }));
    expect(onAction).toHaveBeenCalledTimes(3);

    vi.advanceTimersByTime(60);
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 150, buttons: 2, cancelable: true }));
    expect(onAction).toHaveBeenCalledTimes(4);
    expect(onAction).toHaveBeenNthCalledWith(4, 'nextTab');
  });

  it('cancels an active gesture on pointer stillness when cancelOnIdle is enabled and still suppresses release menu', () => {
    vi.useFakeTimers();
    const flashSpy = vi.spyOn(GestureOverlay.prototype, 'flashHud');
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, cancelOnIdle: true },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      createPointerEvent('pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 140, clientY: 200 }),
    );

    vi.advanceTimersByTime(900);
    expect(flashSpy).toHaveBeenCalledWith(
      '×',
      'Cancelled',
      expect.objectContaining({ showHud: true }),
      140,
      200,
    );

    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 140, clientY: 200 }),
    );
    const menuEvent = new MouseEvent('contextmenu', {
      button: 2,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(menuEvent);

    expect(menuEvent.defaultPrevented).toBe(true);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('resets the idle timer on movement and skips idle cancel when cancelOnIdle is false', () => {
    vi.useFakeTimers();
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: { ...DEFAULT_SETTINGS, cancelOnIdle: true },
      onAction,
    });
    cleanup = controller.teardown;

    // Moving >= 3px before 900ms resets the idle timer so a deliberate stroke completes
    document.body.dispatchEvent(
      createPointerEvent('pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 140, clientY: 200 }),
    );
    vi.advanceTimersByTime(600);
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 132, clientY: 200 }),
    );
    vi.advanceTimersByTime(600);
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 132, clientY: 200 }),
    );
    expect(onAction).toHaveBeenCalledWith('historyBack', undefined);

    // With cancelOnIdle disabled, pausing 1500ms does not cancel
    onAction.mockClear();
    controller.updateSettings({ ...DEFAULT_SETTINGS, cancelOnIdle: false });
    document.body.dispatchEvent(
      createPointerEvent('pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 140, clientY: 200 }),
    );
    vi.advanceTimersByTime(1500);
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 140, clientY: 200 }),
    );
    expect(onAction).toHaveBeenCalledWith('historyBack', undefined);
  });

  it('flashes silent-action HUD confirmation for copyUrl and copyLinkUrl', () => {
    vi.useFakeTimers();
    const flashSpy = vi.spyOn(GestureOverlay.prototype, 'flashHud');
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        bindings: { ...DEFAULT_SETTINGS.bindings, D: 'copyUrl' },
        linkBindings: { ...DEFAULT_SETTINGS.linkBindings, D: 'copyLinkUrl' },
      },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      createPointerEvent('pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 200, clientY: 260 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 200, clientY: 260 }),
    );

    expect(onAction).toHaveBeenNthCalledWith(1, 'copyUrl', undefined);
    expect(flashSpy).toHaveBeenNthCalledWith(
      1,
      '↓',
      'Copy Page URL',
      expect.objectContaining({ showHud: true }),
      200,
      260,
    );

    const anchor = document.createElement('a');
    anchor.href = 'https://example.com/article';
    document.body.appendChild(anchor);

    anchor.dispatchEvent(
      createPointerEvent('pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 200, clientY: 260 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 200, clientY: 260 }),
    );

    expect(onAction).toHaveBeenNthCalledWith(2, 'copyLinkUrl', 'https://example.com/article');
    expect(flashSpy).toHaveBeenNthCalledWith(
      2,
      '↓',
      'Copy Link URL · example.com',
      expect.objectContaining({ showHud: true }),
      200,
      260,
    );
  });

  it('flashes silent-action HUD confirmation for copyMarkdownLink', () => {
    vi.useFakeTimers();
    const flashSpy = vi.spyOn(GestureOverlay.prototype, 'flashHud');
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        bindings: { ...DEFAULT_SETTINGS.bindings, D: 'copyMarkdownLink' },
      },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      createPointerEvent('pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 200, clientY: 260 }),
    );
    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 200, clientY: 260 }),
    );

    expect(onAction).toHaveBeenCalledWith('copyMarkdownLink', undefined);
    expect(flashSpy).toHaveBeenCalledWith(
      '↓',
      'Copy Markdown Link',
      expect.objectContaining({ showHud: true }),
      200,
      260,
    );
  });

  it('routes toggleFullscreen to onToggleFullscreen with start coordinates when provided, else falls back to onAction', () => {
    const traceUrd = (onToggleFullscreen?: (x: number, y: number, target: EventTarget | null) => void) => {
      const onAction = vi.fn();
      const controller = attachGestureController({
        initialSettings: DEFAULT_SETTINGS,
        onAction,
        ...(onToggleFullscreen ? { onToggleFullscreen } : {}),
      });
      cleanup = controller.teardown;

      const video = document.createElement('video');
      document.body.appendChild(video);

      video.dispatchEvent(
        createPointerEvent('pointerdown', {
          button: 2,
          buttons: 2,
          clientX: 150,
          clientY: 160,
          bubbles: true,
        }),
      );
      window.dispatchEvent(
        createPointerEvent('pointermove', { buttons: 2, clientX: 150, clientY: 100 }),
      );
      window.dispatchEvent(
        createPointerEvent('pointermove', { buttons: 2, clientX: 210, clientY: 100 }),
      );
      window.dispatchEvent(
        createPointerEvent('pointermove', { buttons: 2, clientX: 210, clientY: 160 }),
      );
      window.dispatchEvent(
        createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 210, clientY: 160 }),
      );

      controller.teardown();
      return { onAction, video };
    };

    const onToggleFullscreen = vi.fn();
    const first = traceUrd(onToggleFullscreen);
    expect(onToggleFullscreen).toHaveBeenCalledWith(150, 160, first.video);
    expect(first.onAction).not.toHaveBeenCalled();

    const second = traceUrd();
    expect(second.onAction).toHaveBeenCalledWith('toggleFullscreen', undefined);
  });

  it('keeps mini-trail HUD on valid unassigned prefixes and switches to × immediately on dead ends', () => {
    const hudSpy = vi.spyOn(GestureOverlay.prototype, 'updateHud');
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        bindings: { RUL: 'newPrivateWindow' },
        linkBindings: {},
      },
      onAction,
    });
    cleanup = controller.teardown;

    document.body.dispatchEvent(
      createPointerEvent('pointerdown', { button: 2, buttons: 2, clientX: 200, clientY: 200, bubbles: true }),
    );
    // R -> valid prefix of RUL
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 250, clientY: 200 }),
    );
    expect(hudSpy).toHaveBeenLastCalledWith('→', null);

    // U -> still valid prefix RU
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 250, clientY: 150 }),
    );
    expect(hudSpy).toHaveBeenLastCalledWith('→ ↑', null);

    // D -> RUD is a dead end (no bound gesture starts with RUD)
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 250, clientY: 200 }),
    );
    expect(hudSpy).toHaveBeenLastCalledWith('×', 'No matching gesture · release to cancel', true);
    const callsAtDeadEnd = hudSpy.mock.calls.length;

    // Additional turns stay locked in × cancel state without extra HUD updates
    window.dispatchEvent(
      createPointerEvent('pointermove', { buttons: 2, clientX: 200, clientY: 200 }),
    );
    expect(hudSpy.mock.calls.length).toBe(callsAtDeadEnd);

    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: 200, clientY: 200 }),
    );
    expect(onAction).not.toHaveBeenCalled();
  });

  it('shows muted invalid-gesture HUD and cancels action after more than 8 directions', () => {
    const hudSpy = vi.spyOn(GestureOverlay.prototype, 'updateHud');
    const onAction = vi.fn();
    const controller = attachGestureController({
      initialSettings: {
        ...DEFAULT_SETTINGS,
        bindings: { RDRDRDRD: 'newTab' },
        linkBindings: {},
      },
      onAction,
    });
    cleanup = controller.teardown;

    let x = 200;
    let y = 200;
    document.body.dispatchEvent(
      createPointerEvent('pointerdown', { button: 2, buttons: 2, clientX: x, clientY: y, bubbles: true }),
    );

    for (let i = 0; i < 9; i++) {
      x += i % 2 === 0 ? 40 : 0;
      y += i % 2 === 1 ? 40 : 0;
      window.dispatchEvent(
        createPointerEvent('pointermove', { buttons: 2, clientX: x, clientY: y }),
      );
    }

    expect(hudSpy).toHaveBeenLastCalledWith('×', 'Invalid gesture (release to cancel)', true);

    window.dispatchEvent(
      createPointerEvent('pointerup', { button: 2, buttons: 0, clientX: x, clientY: y }),
    );
    expect(onAction).not.toHaveBeenCalled();
  });
});
