import { extractHostname, isDomainExcluded } from '../core/domain-matcher';
import { GestureRecognizer, resolveGestureAction } from '../core/gesture-engine';
import {
  formatActionHudLabel,
  formatGestureArrows,
  type ActionId,
} from '../shared/actions';
import {
  DEFAULT_SETTINGS,
  type BypassModifier,
  type TrailcastSettings,
} from '../shared/defaults';
import { GestureOverlay } from './overlay';

const DOUBLE_RIGHT_CLICK_WINDOW_MS = 400;
const POINTER_MOUSE_DEDUP_MS = 100;
const WHEEL_DELTA_THRESHOLD = 60;
const WHEEL_COOLDOWN_MS = 100;
const WHEEL_ACCUM_RESET_MS = 200;
const MIN_SUBFRAME_DIMENSION = 120;

export interface GestureControllerOptions {
  initialSettings?: TrailcastSettings;
  isContextValid?: () => boolean;
  getTopPageUrl?: () => string | null;
  isSubframe?: () => boolean;
  getViewportSize?: () => { width: number; height: number };
  onAction: (actionId: ActionId, linkUrl?: string) => void;
}

export interface GestureControllerHandle {
  updateSettings: (next: TrailcastSettings) => void;
  teardown: () => void;
}

function isMousePointerEvent(event: Event): boolean {
  if (!('pointerType' in event)) return true;
  const pointerType = (event as PointerEvent).pointerType;
  return !pointerType || pointerType === 'mouse';
}

function isBypassModifierActive(
  event: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean },
  modifier: BypassModifier,
): boolean {
  switch (modifier) {
    case 'shift':
      return event.shiftKey;
    case 'alt':
      return event.altKey;
    case 'ctrl':
      return event.ctrlKey;
    case 'none':
      return false;
  }
}

function extractSafeLinkUrl(target: EventTarget | null): string | undefined {
  if (!(target instanceof Element)) return undefined;
  const anchor = target.closest('a[href]');
  if (!(anchor instanceof HTMLAnchorElement)) return undefined;

  try {
    const parsed = new URL(anchor.href);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export function attachGestureController({
  initialSettings = structuredClone(DEFAULT_SETTINGS),
  isContextValid = () => true,
  getTopPageUrl = () => null,
  isSubframe = () => window.self !== window.top,
  getViewportSize = () => ({ width: window.innerWidth, height: window.innerHeight }),
  onAction,
}: GestureControllerOptions): GestureControllerHandle {
  let settings: TrailcastSettings = initialSettings;
  let recognizer = new GestureRecognizer(settings.sensitivity);
  const overlay = new GestureOverlay();

  let isTracking = false;
  let trackingMode: 'pointer' | 'mouse' | null = null;
  let isPointerRightHeld = false;
  let isPointerLeftHeld = false;
  let isLeftChordPressed = false;
  let isRightChordPressed = false;
  let pointerListenersAttached = false;
  let lastPointerDownButton: number | null = null;
  let lastPointerDownTime = -Infinity;
  let lastPointerRockerTime = -Infinity;
  let overlayStarted = false;
  let startX = 0;
  let startY = 0;
  let startLinkUrl: string | undefined;
  let rockerTriggered = false;
  let wheelTriggered = false;
  let wheelDeltaAccum = 0;
  let lastWheelSwitchTimestamp = -Infinity;
  let lastWheelEventTimestamp = -Infinity;
  let suppressNextContextMenu = false;
  let suppressNextClick = false;
  let suppressContextMenuTimer: number | null = null;
  let suppressClickTimer: number | null = null;
  let compatRightMouseUpTimer: number | null = null;
  let sawRightMouseDownOnPage = false;
  let rightDownResetTimer: number | null = null;
  let lastRightDownTimestamp = 0;

  const isActiveOnCurrentPage = (): boolean => {
    if (!settings.enabled) return false;
    if (isSubframe()) {
      const { width, height } = getViewportSize();
      if (width < MIN_SUBFRAME_DIMENSION || height < MIN_SUBFRAME_DIMENSION) {
        return false;
      }
    }
    if (isDomainExcluded(window.location.href, settings.excludedDomains)) {
      return false;
    }
    const topPageUrl = getTopPageUrl();
    if (topPageUrl && isDomainExcluded(topPageUrl, settings.excludedDomains)) {
      return false;
    }
    return true;
  };

  const resetWheelAccum = (): void => {
    wheelDeltaAccum = 0;
    lastWheelEventTimestamp = -Infinity;
  };

  const markRightDownOnPage = (): void => {
    sawRightMouseDownOnPage = true;
    if (rightDownResetTimer !== null) {
      window.clearTimeout(rightDownResetTimer);
      rightDownResetTimer = null;
    }
  };

  const clearRightDownState = (): void => {
    sawRightMouseDownOnPage = false;
    if (rightDownResetTimer !== null) {
      window.clearTimeout(rightDownResetTimer);
      rightDownResetTimer = null;
    }
  };

  const clearSuppressionTimers = (): void => {
    if (suppressContextMenuTimer !== null) {
      window.clearTimeout(suppressContextMenuTimer);
      suppressContextMenuTimer = null;
    }
    if (suppressClickTimer !== null) {
      window.clearTimeout(suppressClickTimer);
      suppressClickTimer = null;
    }
  };

  const clearCompatRightMouseUpSuppression = (): void => {
    if (compatRightMouseUpTimer !== null) {
      window.clearTimeout(compatRightMouseUpTimer);
      compatRightMouseUpTimer = null;
    }
    window.removeEventListener('mouseup', handleCompatRightMouseUp, true);
  };

  const handleCompatRightMouseUp = (event: MouseEvent): void => {
    if (event.button !== 2) return;
    event.stopPropagation();
    clearCompatRightMouseUpSuppression();
  };

  const suppressCompatRightMouseUp = (): void => {
    clearCompatRightMouseUpSuppression();
    window.addEventListener('mouseup', handleCompatRightMouseUp, true);
    compatRightMouseUpTimer = window.setTimeout(
      clearCompatRightMouseUpSuppression,
      POINTER_MOUSE_DEDUP_MS,
    );
  };

  const scheduleRightDownClear = (): void => {
    if (rightDownResetTimer !== null) {
      window.clearTimeout(rightDownResetTimer);
    }
    rightDownResetTimer = window.setTimeout(() => {
      sawRightMouseDownOnPage = false;
      rightDownResetTimer = null;
    }, 250);
  };

  const scheduleContextMenuSuppressionClear = (): void => {
    if (suppressContextMenuTimer !== null) {
      window.clearTimeout(suppressContextMenuTimer);
    }
    suppressContextMenuTimer = window.setTimeout(() => {
      suppressNextContextMenu = false;
      suppressContextMenuTimer = null;
    }, 250);
  };

  const scheduleClickSuppressionClear = (): void => {
    if (suppressClickTimer !== null) {
      window.clearTimeout(suppressClickTimer);
    }
    suppressClickTimer = window.setTimeout(() => {
      suppressNextClick = false;
      suppressClickTimer = null;
    }, 250);
  };

  const handleDeferredRightUp = (event: MouseEvent): void => {
    if (!isMousePointerEvent(event) || event.button !== 2) return;
    window.removeEventListener('pointerup', handleDeferredRightUp, true);
    window.removeEventListener('mouseup', handleDeferredRightUp, true);
    resetWheelAccum();
    scheduleRightDownClear();
    scheduleContextMenuSuppressionClear();
  };

  const awaitRightMouseUpToClearSuppression = (): void => {
    if (suppressContextMenuTimer !== null) {
      window.clearTimeout(suppressContextMenuTimer);
      suppressContextMenuTimer = null;
    }
    window.removeEventListener('pointerup', handleDeferredRightUp, true);
    window.removeEventListener('mouseup', handleDeferredRightUp, true);
    window.addEventListener('pointerup', handleDeferredRightUp, true);
    window.addEventListener('mouseup', handleDeferredRightUp, true);
  };

  const handleDeferredLeftUp = (event: MouseEvent): void => {
    if (!isMousePointerEvent(event) || event.button !== 0) return;
    window.removeEventListener('pointerup', handleDeferredLeftUp, true);
    window.removeEventListener('mouseup', handleDeferredLeftUp, true);
    scheduleClickSuppressionClear();
  };

  const awaitLeftMouseUpToClearClickSuppression = (): void => {
    if (suppressClickTimer !== null) {
      window.clearTimeout(suppressClickTimer);
      suppressClickTimer = null;
    }
    window.removeEventListener('pointerup', handleDeferredLeftUp, true);
    window.removeEventListener('mouseup', handleDeferredLeftUp, true);
    window.addEventListener('pointerup', handleDeferredLeftUp, true);
    window.addEventListener('mouseup', handleDeferredLeftUp, true);
  };

  const attachPointerHoldListeners = (): void => {
    if (pointerListenersAttached) return;
    // Capture listeners on `window` still receive events when a canvas element calls setPointerCapture().
    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('pointerup', handlePointerUp, true);
    window.addEventListener('pointercancel', handlePointerCancel, true);
    pointerListenersAttached = true;
  };

  const detachPointerHoldListenersIfIdle = (): void => {
    if (!pointerListenersAttached || isTracking || isPointerRightHeld || isPointerLeftHeld) {
      return;
    }
    window.removeEventListener('pointermove', handlePointerMove, true);
    window.removeEventListener('pointerup', handlePointerUp, true);
    window.removeEventListener('pointercancel', handlePointerCancel, true);
    pointerListenersAttached = false;
    if (!isTracking) {
      window.removeEventListener('mousemove', handleMouseMove, true);
      window.removeEventListener('blur', handleWindowBlur, false);
      document.removeEventListener('visibilitychange', handleCancel, true);
    }
  };

  const stopTracking = (fade = false): void => {
    if (!isTracking) return;
    const hadOverlay = overlayStarted;
    isTracking = false;
    trackingMode = null;
    overlayStarted = false;
    startLinkUrl = undefined;
    resetWheelAccum();
    recognizer.reset();

    if (fade && hadOverlay) {
      overlay.fadeOut();
    } else {
      overlay.destroy();
    }

    if (!isPointerRightHeld) {
      window.removeEventListener('mousemove', handleMouseMove, true);
    }
    window.removeEventListener('mouseup', handleMouseUp, true);
    window.removeEventListener('keydown', handleKeyDown, true);
    detachPointerHoldListenersIfIdle();
    if (!pointerListenersAttached) {
      window.removeEventListener('blur', handleWindowBlur, false);
      document.removeEventListener('visibilitychange', handleCancel, true);
    }
  };

  const handleWheel = (event: WheelEvent): void => {
    if (!isContextValid()) {
      teardown();
      return;
    }
    if (
      isBypassModifierActive(event, settings.bypassModifier) ||
      !isActiveOnCurrentPage() ||
      !settings.wheelGestures ||
      event.deltaY === 0
    ) {
      return;
    }
    if (!isTracking && (event.buttons & 2) === 0) return;

    event.preventDefault();
    event.stopPropagation();

    wheelTriggered = true;
    suppressNextContextMenu = true;
    awaitRightMouseUpToClearSuppression();

    if (isTracking) {
      overlayStarted = false;
      overlay.destroy();
      recognizer.reset();
    }

    const now = Date.now();
    if (
      now - lastWheelEventTimestamp > WHEEL_ACCUM_RESET_MS ||
      (wheelDeltaAccum !== 0 && Math.sign(event.deltaY) !== Math.sign(wheelDeltaAccum))
    ) {
      wheelDeltaAccum = 0;
    }
    lastWheelEventTimestamp = now;

    if (now - lastWheelSwitchTimestamp < WHEEL_COOLDOWN_MS) {
      return;
    }

    wheelDeltaAccum += event.deltaY;
    if (Math.abs(wheelDeltaAccum) < WHEEL_DELTA_THRESHOLD) {
      return;
    }

    const scrollUp = wheelDeltaAccum < 0;
    const action: ActionId = settings.invertWheelDirection
      ? scrollUp
        ? 'nextTab'
        : 'previousTab'
      : scrollUp
        ? 'previousTab'
        : 'nextTab';
    wheelDeltaAccum = 0;
    lastWheelSwitchTimestamp = now;
    onAction(action);
  };

  const syncWheelListener = (): void => {
    window.removeEventListener('wheel', handleWheel, true);
    if (settings.wheelGestures) {
      window.addEventListener('wheel', handleWheel, { capture: true, passive: false });
    }
  };

  const resetPointerHoldState = (): void => {
    isPointerRightHeld = false;
    isPointerLeftHeld = false;
    isLeftChordPressed = false;
    isRightChordPressed = false;
  };

  const handleCancel = (): void => {
    resetPointerHoldState();
    stopTracking(false);
    detachPointerHoldListenersIfIdle();
    resetWheelAccum();
    clearRightDownState();
  };

  const handleWindowBlur = (event: FocusEvent): void => {
    // Element blur events (e.g. an autofocused search box losing focus on first right-click)
    // travel through the capture phase on window; only cancel when the window itself blurs.
    if (event.target !== event.currentTarget) return;
    resetPointerHoldState();
    stopTracking(false);
    detachPointerHoldListenersIfIdle();
    resetWheelAccum();
    clearRightDownState();
  };

  const handlePageShow = (): void => {
    clearRightDownState();
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      resetPointerHoldState();
      stopTracking(false);
      detachPointerHoldListenersIfIdle();
    }
  };

  const processTrackingMove = (clientX: number, clientY: number): void => {
    const directionAdded = recognizer.move(clientX, clientY);

    if (recognizer.isActivated()) {
      if (!overlayStarted) {
        overlayStarted = true;
        // Start from the original down point so the 12px deadzone leaves no visual gap.
        overlay.start(startX, startY, settings.trail);
      }
      overlay.addPoint(clientX, clientY);

      if (directionAdded) {
        const sequence = recognizer.getSequence();
        const actionId = resolveGestureAction(sequence, settings, Boolean(startLinkUrl));
        const linkHost = startLinkUrl
          ? extractHostname(startLinkUrl)?.replace(/^www\./, '')
          : undefined;
        const label = actionId ? formatActionHudLabel(actionId, linkHost) : null;
        overlay.updateHud(formatGestureArrows(sequence), label);
      }
    }
  };

  const finishTrackingStroke = (): void => {
    const sequence = recognizer.getSequence();
    const activated = recognizer.isActivated();
    const linkUrl = startLinkUrl;
    const hadRocker = rockerTriggered;
    const hadWheel = wheelTriggered;
    rockerTriggered = false;
    wheelTriggered = false;

    scheduleRightDownClear();
    stopTracking(true);

    if (hadRocker || hadWheel) {
      suppressNextContextMenu = true;
      scheduleContextMenuSuppressionClear();
      return;
    }

    if (activated && sequence) {
      // On Windows, `contextmenu` fires on release; suppress it when a gesture ran.
      suppressNextContextMenu = true;
      scheduleContextMenuSuppressionClear();

      const actionId = resolveGestureAction(sequence, settings, Boolean(linkUrl));
      if (actionId) {
        onAction(actionId, linkUrl);
      }
    } else if (activated) {
      suppressNextContextMenu = true;
      scheduleContextMenuSuppressionClear();
    }
  };

  const beginStrokeTracking = (event: MouseEvent, mode: 'pointer' | 'mouse'): void => {
    rockerTriggered = false;
    wheelTriggered = false;
    resetWheelAccum();
    isTracking = true;
    trackingMode = mode;
    overlayStarted = false;
    startX = event.clientX;
    startY = event.clientY;
    startLinkUrl = extractSafeLinkUrl(event.target);
    recognizer = new GestureRecognizer(settings.sensitivity);
    recognizer.start(startX, startY);

    if (mode === 'pointer') {
      attachPointerHoldListeners();
    } else {
      window.addEventListener('mouseup', handleMouseUp, true);
    }
    window.addEventListener('mousemove', handleMouseMove, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleWindowBlur, false);
    document.addEventListener('visibilitychange', handleCancel, true);
  };

  const handleMouseMove = (event: MouseEvent): void => {
    if (isPointerRightHeld || (isTracking && trackingMode === 'pointer')) {
      if ((event.buttons & 2) !== 0) {
        event.stopPropagation();
      }
      return;
    }

    if (!isTracking || trackingMode !== 'mouse') return;

    // If right button was released outside the viewport, end cleanly
    if ((event.buttons & 2) === 0) {
      stopTracking(false);
      return;
    }

    event.stopPropagation();
    processTrackingMove(event.clientX, event.clientY);
  };

  const handleMouseUp = (event: MouseEvent): void => {
    if (!isTracking || trackingMode !== 'mouse' || event.button !== 2) return;
    event.stopPropagation();
    finishTrackingStroke();
  };

  const handlePointerMove = (event: MouseEvent): void => {
    if (!isMousePointerEvent(event)) return;

    // Per Pointer Events spec, pressing/releasing a second button while another is held
    // arrives as `pointermove` with `button` set to the changed button instead of `pointerdown`.
    if (isPointerRightHeld) {
      event.stopPropagation();

      if (settings.rockerGestures && event.button === 0 && (event.buttons & 2) !== 0) {
        if ((event.buttons & 1) !== 0) {
          if (
            !isLeftChordPressed &&
            isActiveOnCurrentPage() &&
            !isBypassModifierActive(event, settings.bypassModifier)
          ) {
            isLeftChordPressed = true;
            lastPointerRockerTime = Date.now();
            rockerTriggered = true;
            suppressNextClick = true;
            suppressNextContextMenu = true;
            clearSuppressionTimers();
            stopTracking(false);
            onAction('historyBack');
          }
          return;
        }

        isLeftChordPressed = false;
        if (suppressNextClick) {
          scheduleClickSuppressionClear();
        }
        if (!isTracking) return;
      }

      if ((event.buttons & 1) === 0) {
        isLeftChordPressed = false;
      }

      if ((event.buttons & 2) === 0) {
        isPointerRightHeld = false;
        isLeftChordPressed = false;
        stopTracking(false);
        detachPointerHoldListenersIfIdle();
        resetWheelAccum();
        scheduleRightDownClear();
        if (suppressNextContextMenu) {
          scheduleContextMenuSuppressionClear();
        }
        return;
      }
    }

    if (settings.rockerGestures && isPointerLeftHeld) {
      if (event.button === 2 && (event.buttons & 1) !== 0 && (event.buttons & 2) !== 0) {
        event.stopPropagation();
        if (
          !isRightChordPressed &&
          isActiveOnCurrentPage() &&
          !isBypassModifierActive(event, settings.bypassModifier)
        ) {
          isRightChordPressed = true;
          lastPointerRockerTime = Date.now();
          markRightDownOnPage();
          suppressNextContextMenu = true;
          suppressNextClick = true;
          clearSuppressionTimers();
          onAction('historyForward');
        }
        return;
      }

      if (event.button === 2 && (event.buttons & 2) === 0 && (event.buttons & 1) !== 0) {
        event.stopPropagation();
        isRightChordPressed = false;
        resetWheelAccum();
        scheduleRightDownClear();
        if (suppressNextContextMenu) {
          scheduleContextMenuSuppressionClear();
        }
        return;
      }

      if ((event.buttons & 2) === 0) {
        isRightChordPressed = false;
      }

      if ((event.buttons & 1) === 0) {
        isPointerLeftHeld = false;
        isRightChordPressed = false;
        detachPointerHoldListenersIfIdle();
        if (suppressNextClick) {
          scheduleClickSuppressionClear();
        }
        return;
      }
    }

    if (isTracking && trackingMode === 'pointer') {
      processTrackingMove(event.clientX, event.clientY);
    }
  };

  const handlePointerUp = (event: MouseEvent): void => {
    if (!isMousePointerEvent(event)) return;

    if (isTracking && trackingMode === 'pointer' && event.button === 2) {
      event.stopPropagation();
      suppressCompatRightMouseUp();
      isPointerRightHeld = false;
      isLeftChordPressed = false;
      finishTrackingStroke();
      detachPointerHoldListenersIfIdle();
      return;
    }

    if (isPointerRightHeld && (event.button === 2 || (event.buttons & 2) === 0)) {
      event.stopPropagation();
      suppressCompatRightMouseUp();
      isPointerRightHeld = false;
      isLeftChordPressed = false;
      resetWheelAccum();
      scheduleRightDownClear();
      if (suppressNextContextMenu) {
        scheduleContextMenuSuppressionClear();
      }
    }

    if (isPointerLeftHeld && (event.button === 0 || (event.buttons & 1) === 0)) {
      isPointerLeftHeld = false;
      isRightChordPressed = false;
      if (suppressNextClick) {
        scheduleClickSuppressionClear();
      }
    }

    detachPointerHoldListenersIfIdle();
  };

  const handlePointerCancel = (event: MouseEvent): void => {
    if (!isMousePointerEvent(event)) return;
    handleCancel();
  };

  const handlePointerDown = (event: MouseEvent): void => {
    if (!isMousePointerEvent(event)) return;

    // Orphaned scripts from a previous extension reload lose runtime.id and
    // must detach immediately instead of rendering duplicate overlays.
    if (!isContextValid()) {
      teardown();
      return;
    }

    lastPointerDownButton = event.button;
    lastPointerDownTime = Date.now();

    if (!isActiveOnCurrentPage()) return;

    // Check bypass modifier before rocker/stroke handlers so Shift/Alt/Ctrl + click passes raw events through.
    if (isBypassModifierActive(event, settings.bypassModifier)) {
      if (event.button === 2) {
        markRightDownOnPage();
      }
      return;
    }

    if (settings.rockerGestures) {
      if (event.button === 0 && (event.buttons & 2) !== 0) {
        event.stopPropagation();
        isLeftChordPressed = true;
        lastPointerRockerTime = Date.now();
        rockerTriggered = true;
        suppressNextClick = true;
        suppressNextContextMenu = true;
        stopTracking(false);
        awaitRightMouseUpToClearSuppression();
        awaitLeftMouseUpToClearClickSuppression();
        onAction('historyBack');
        return;
      }

      if (event.button === 2 && (event.buttons & 1) !== 0) {
        event.stopPropagation();
        isRightChordPressed = true;
        lastPointerRockerTime = Date.now();
        markRightDownOnPage();
        suppressNextContextMenu = true;
        suppressNextClick = true;
        awaitRightMouseUpToClearSuppression();
        awaitLeftMouseUpToClearClickSuppression();
        onAction('historyForward');
        return;
      }

      if (event.button === 0) {
        isPointerLeftHeld = true;
        isRightChordPressed = false;
        attachPointerHoldListeners();
        window.addEventListener('blur', handleWindowBlur, false);
        document.addEventListener('visibilitychange', handleCancel, true);
        return;
      }
    }

    if (event.button !== 2) return;

    markRightDownOnPage();

    // macOS/Linux emit `contextmenu` on down; allow a quick double right-click to open it.
    if (settings.doubleRightClickContextMenu) {
      const now = Date.now();
      if (now - lastRightDownTimestamp <= DOUBLE_RIGHT_CLICK_WINDOW_MS) {
        lastRightDownTimestamp = 0;
        suppressNextContextMenu = false;
        return;
      }
      lastRightDownTimestamp = now;
      suppressNextContextMenu = true;
    }

    // Stop page/canvas drag handlers without preventDefault() so plain right-click still fires contextmenu.
    event.stopPropagation();
    isPointerRightHeld = true;
    isLeftChordPressed = false;
    beginStrokeTracking(event, 'pointer');
  };

  const handleMouseDown = (event: MouseEvent): void => {
    if (!isContextValid()) {
      teardown();
      return;
    }

    const now = Date.now();
    // Skip compatibility mouse events generated right after a pointer event so
    // gestures, rockers, and double-right-click windows never fire twice.
    const isActivePointerRightDown = isPointerRightHeld && event.button === 2;
    const isRecentPointerRocker = now - lastPointerRockerTime < POINTER_MOUSE_DEDUP_MS;
    if (
      isPointerRightHeld ||
      isPointerLeftHeld ||
      (event.button === lastPointerDownButton && now - lastPointerDownTime < POINTER_MOUSE_DEDUP_MS) ||
      isRecentPointerRocker
    ) {
      if (isActivePointerRightDown || isRecentPointerRocker) {
        event.stopPropagation();
      }
      return;
    }

    if (!isActiveOnCurrentPage()) return;

    if (isBypassModifierActive(event, settings.bypassModifier)) {
      if (event.button === 2) {
        markRightDownOnPage();
      }
      return;
    }

    // Continuous rocker gestures:
    // - Hold right + click left repeatedly -> Back
    // - Hold left + click right repeatedly -> Forward
    if (settings.rockerGestures) {
      if (event.button === 0 && (event.buttons & 2) !== 0) {
        event.stopPropagation();
        rockerTriggered = true;
        suppressNextClick = true;
        suppressNextContextMenu = true;
        stopTracking(false);
        awaitRightMouseUpToClearSuppression();
        awaitLeftMouseUpToClearClickSuppression();
        onAction('historyBack');
        return;
      }

      if (event.button === 2 && (event.buttons & 1) !== 0) {
        event.stopPropagation();
        markRightDownOnPage();
        suppressNextContextMenu = true;
        suppressNextClick = true;
        awaitRightMouseUpToClearSuppression();
        awaitLeftMouseUpToClearClickSuppression();
        onAction('historyForward');
        return;
      }
    }

    if (event.button !== 2) return;

    markRightDownOnPage();

    if (settings.doubleRightClickContextMenu) {
      if (now - lastRightDownTimestamp <= DOUBLE_RIGHT_CLICK_WINDOW_MS) {
        lastRightDownTimestamp = 0;
        suppressNextContextMenu = false;
        return;
      }
      lastRightDownTimestamp = now;
      suppressNextContextMenu = true;
    }

    event.stopPropagation();
    beginStrokeTracking(event, 'mouse');
  };

  const handleContextMenu = (event: MouseEvent): void => {
    // Paused or excluded sites (and bypassed clicks) must never have their native context menu intercepted.
    if (!isActiveOnCurrentPage() || isBypassModifierActive(event, settings.bypassModifier)) {
      clearRightDownState();
      return;
    }

    // If rocker or wheel gestures navigated/switched tabs while right-click was held,
    // the destination page sees a right-release contextmenu (button === 2) with no prior mousedown.
    const shouldSuppressOrphanedRightRelease =
      (settings.rockerGestures || settings.wheelGestures) &&
      event.button === 2 &&
      !sawRightMouseDownOnPage;

    clearRightDownState();

    if (!suppressNextContextMenu && !shouldSuppressOrphanedRightRelease) return;
    event.preventDefault();
    event.stopPropagation();
    suppressNextContextMenu = false;
  };

  const handleClick = (event: MouseEvent): void => {
    if (!suppressNextClick) return;
    event.preventDefault();
    event.stopPropagation();
    suppressNextClick = false;
  };

  const teardown = (): void => {
    resetPointerHoldState();
    stopTracking(false);
    detachPointerHoldListenersIfIdle();
    overlay.destroy();
    resetWheelAccum();
    clearRightDownState();
    clearSuppressionTimers();
    clearCompatRightMouseUpSuppression();
    window.removeEventListener('pointerdown', handlePointerDown, true);
    window.removeEventListener('mousedown', handleMouseDown, true);
    window.removeEventListener('mousemove', handleMouseMove, true);
    window.removeEventListener('pointerup', handleDeferredRightUp, true);
    window.removeEventListener('mouseup', handleDeferredRightUp, true);
    window.removeEventListener('pointerup', handleDeferredLeftUp, true);
    window.removeEventListener('mouseup', handleDeferredLeftUp, true);
    window.removeEventListener('wheel', handleWheel, true);
    window.removeEventListener('contextmenu', handleContextMenu, true);
    window.removeEventListener('click', handleClick, true);
    window.removeEventListener('pageshow', handlePageShow);
  };

  window.addEventListener('pointerdown', handlePointerDown, true);
  window.addEventListener('mousedown', handleMouseDown, true);
  window.addEventListener('contextmenu', handleContextMenu, true);
  window.addEventListener('click', handleClick, true);
  window.addEventListener('pageshow', handlePageShow);
  syncWheelListener();

  return {
    updateSettings(next: TrailcastSettings) {
      settings = next;
      if (!isTracking) {
        recognizer = new GestureRecognizer(next.sensitivity);
      }
      syncWheelListener();
    },
    teardown,
  };
}
