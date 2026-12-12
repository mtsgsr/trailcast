import { extractHostname, isDomainExcluded } from '../core/domain-matcher';
import { GestureRecognizer, resolveGestureAction } from '../core/gesture-engine';
import {
  formatActionHudLabel,
  formatGestureArrows,
  type ActionId,
} from '../shared/actions';
import {
  DEFAULT_SETTINGS,
  WHEEL_SPEED_PRESETS,
  type BypassModifier,
  type TrailcastSettings,
  type TriggerButton,
} from '../shared/defaults';
import { t } from '../shared/i18n';
import { GestureOverlay } from './overlay';

const DOUBLE_RIGHT_CLICK_WINDOW_MS = 400;
const POINTER_MOUSE_DEDUP_MS = 100;
const WHEEL_ACCUM_RESET_MS = 200;
const IDLE_CANCEL_MS = 900;
const IDLE_MOVE_RESET_PX = 3;
const MIN_SUBFRAME_DIMENSION = 120;

const SILENT_FEEDBACK_ACTIONS = new Set<ActionId>([
  'openLinkInBackground',
  'copyUrl',
  'copyLinkUrl',
  'copyMarkdownLink',
  'pinTab',
  'muteTab',
  'zoomIn',
  'zoomOut',
  'zoomReset',
]);

export interface GestureControllerOptions {
  initialSettings?: TrailcastSettings;
  isContextValid?: () => boolean;
  getTopPageUrl?: () => string | null;
  isSubframe?: () => boolean;
  getViewportSize?: () => { width: number; height: number };
  onAction: (actionId: ActionId, linkUrl?: string) => void;
  onWheelAction?: (actionId: ActionId) => void;
  onToggleFullscreen?: (startX: number, startY: number, startTarget: EventTarget | null) => void;
}

export interface GestureControllerHandle {
  updateSettings: (next: TrailcastSettings) => void;
  showNotice: (badge: string, label: string) => void;
  teardown: () => void;
}

function getTriggerButtonMeta(triggerButton: TriggerButton): { button: number; mask: number } {
  return triggerButton === 'middle' ? { button: 1, mask: 4 } : { button: 2, mask: 2 };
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
  onWheelAction,
  onToggleFullscreen,
}: GestureControllerOptions): GestureControllerHandle {
  let settings: TrailcastSettings = initialSettings;
  let recognizer = new GestureRecognizer(settings.sensitivity);
  const overlay = new GestureOverlay();

  let isTracking = false;
  let trackingMode: 'pointer' | 'mouse' | null = null;
  let isPointerTriggerHeld = false;
  let pointerTriggerButton: number | null = null;
  let pointerTriggerMask = 0;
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
  let lastClientX = 0;
  let lastClientY = 0;
  let startLinkUrl: string | undefined;
  let startTarget: EventTarget | null = null;
  let rockerTriggered = false;
  let wheelTriggered = false;
  let wheelDeltaAccum = 0;
  let lastWheelSwitchTimestamp = -Infinity;
  let lastWheelEventTimestamp = -Infinity;
  let suppressNextContextMenu = false;
  let suppressNextClick = false;
  let suppressNextAuxClick = false;
  let suppressContextMenuTimer: number | null = null;
  let suppressClickTimer: number | null = null;
  let suppressAuxClickTimer: number | null = null;
  let idleCancelTimer: number | null = null;
  let idleAnchorX = 0;
  let idleAnchorY = 0;
  let compatTriggerMouseUpTimer: number | null = null;
  let compatTriggerButton: number | null = null;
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
    if (suppressAuxClickTimer !== null) {
      window.clearTimeout(suppressAuxClickTimer);
      suppressAuxClickTimer = null;
    }
  };

  const clearCompatTriggerMouseUpSuppression = (): void => {
    if (compatTriggerMouseUpTimer !== null) {
      window.clearTimeout(compatTriggerMouseUpTimer);
      compatTriggerMouseUpTimer = null;
    }
    compatTriggerButton = null;
    window.removeEventListener('mouseup', handleCompatTriggerMouseUp, true);
  };

  const handleCompatTriggerMouseUp = (event: MouseEvent): void => {
    if (compatTriggerButton === null || event.button !== compatTriggerButton) return;
    event.stopPropagation();
    clearCompatTriggerMouseUpSuppression();
  };

  const suppressCompatTriggerMouseUp = (button: number): void => {
    clearCompatTriggerMouseUpSuppression();
    compatTriggerButton = button;
    window.addEventListener('mouseup', handleCompatTriggerMouseUp, true);
    compatTriggerMouseUpTimer = window.setTimeout(
      clearCompatTriggerMouseUpSuppression,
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

  const scheduleAuxClickSuppressionClear = (): void => {
    if (suppressAuxClickTimer !== null) {
      window.clearTimeout(suppressAuxClickTimer);
    }
    suppressAuxClickTimer = window.setTimeout(() => {
      suppressNextAuxClick = false;
      suppressAuxClickTimer = null;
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

  const handleDeferredMiddleUp = (event: MouseEvent): void => {
    if (!isMousePointerEvent(event) || event.button !== 1) return;
    window.removeEventListener('pointerup', handleDeferredMiddleUp, true);
    window.removeEventListener('mouseup', handleDeferredMiddleUp, true);
    scheduleAuxClickSuppressionClear();
  };

  const awaitMiddleMouseUpToClearAuxSuppression = (): void => {
    if (suppressAuxClickTimer !== null) {
      window.clearTimeout(suppressAuxClickTimer);
      suppressAuxClickTimer = null;
    }
    window.removeEventListener('pointerup', handleDeferredMiddleUp, true);
    window.removeEventListener('mouseup', handleDeferredMiddleUp, true);
    window.addEventListener('pointerup', handleDeferredMiddleUp, true);
    window.addEventListener('mouseup', handleDeferredMiddleUp, true);
  };

  const clearIdleCancelTimer = (): void => {
    if (idleCancelTimer !== null) {
      window.clearTimeout(idleCancelTimer);
      idleCancelTimer = null;
    }
  };

  const scheduleIdleCancel = (): void => {
    clearIdleCancelTimer();
    if (!settings.cancelOnIdle || !isTracking || !recognizer.isActivated()) return;
    idleCancelTimer = window.setTimeout(() => {
      idleCancelTimer = null;
      if (!isTracking || !recognizer.isActivated()) return;
      const releaseButton =
        pointerTriggerButton ?? getTriggerButtonMeta(settings.triggerButton).button;
      const releaseX = lastClientX;
      const releaseY = lastClientY;
      const trailSettings = settings.trail;
      stopTracking(false);
      if (releaseButton === 2) {
        suppressNextContextMenu = true;
        awaitRightMouseUpToClearSuppression();
      } else if (releaseButton === 1) {
        suppressNextAuxClick = true;
        awaitMiddleMouseUpToClearAuxSuppression();
      }
      overlay.flashHud('×', t('hudGestureCancelled'), trailSettings, releaseX, releaseY);
    }, IDLE_CANCEL_MS);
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
    if (!pointerListenersAttached || isTracking || isPointerTriggerHeld || isPointerLeftHeld) {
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
    clearIdleCancelTimer();
    if (!isTracking) return;
    const hadOverlay = overlayStarted;
    isTracking = false;
    trackingMode = null;
    overlayStarted = false;
    startLinkUrl = undefined;
    startTarget = null;
    resetWheelAccum();
    recognizer.reset();

    if (fade && hadOverlay) {
      overlay.fadeOut();
    } else {
      overlay.destroy();
    }

    if (!isPointerTriggerHeld) {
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
    const trackingRightButton = isTracking && settings.triggerButton === 'right';
    if (!trackingRightButton && (event.buttons & 2) === 0) return;

    event.preventDefault();
    event.stopPropagation();

    wheelTriggered = true;
    suppressNextContextMenu = true;
    awaitRightMouseUpToClearSuppression();

    if (isTracking) {
      clearIdleCancelTimer();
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

    const { cooldownMs, deltaThreshold } = WHEEL_SPEED_PRESETS[settings.wheelSpeed];

    if (now - lastWheelSwitchTimestamp < cooldownMs) {
      return;
    }

    wheelDeltaAccum += event.deltaY;
    if (Math.abs(wheelDeltaAccum) < deltaThreshold) {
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
    (onWheelAction ?? onAction)(action);
  };

  const syncWheelListener = (): void => {
    window.removeEventListener('wheel', handleWheel, true);
    if (settings.wheelGestures) {
      window.addEventListener('wheel', handleWheel, { capture: true, passive: false });
    }
  };

  const resetPointerHoldState = (): void => {
    isPointerTriggerHeld = false;
    pointerTriggerButton = null;
    pointerTriggerMask = 0;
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
    lastClientX = clientX;
    lastClientY = clientY;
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

      if (
        idleCancelTimer === null ||
        Math.hypot(clientX - idleAnchorX, clientY - idleAnchorY) >= IDLE_MOVE_RESET_PX
      ) {
        idleAnchorX = clientX;
        idleAnchorY = clientY;
        scheduleIdleCancel();
      }
    }
  };

  const finishTrackingStroke = (releaseButton: number): void => {
    const sequence = recognizer.getSequence();
    const activated = recognizer.isActivated();
    const linkUrl = startLinkUrl;
    const downX = startX;
    const downY = startY;
    const downTarget = startTarget;
    const releaseX = lastClientX;
    const releaseY = lastClientY;
    const trailSettings = settings.trail;
    const hadRocker = rockerTriggered;
    const hadWheel = wheelTriggered;
    rockerTriggered = false;
    wheelTriggered = false;

    if (releaseButton === 2) {
      scheduleRightDownClear();
    }

    if (hadRocker || hadWheel) {
      stopTracking(true);
      suppressNextContextMenu = true;
      scheduleContextMenuSuppressionClear();
      return;
    }

    if (activated && releaseButton === 1) {
      // Suppress the browser's release `auxclick` when a middle-drag gesture ran over a link.
      suppressNextAuxClick = true;
      scheduleAuxClickSuppressionClear();
    }

    if (activated && sequence) {
      if (releaseButton === 2) {
        // On Windows, `contextmenu` fires on release; suppress it when a gesture ran.
        suppressNextContextMenu = true;
        scheduleContextMenuSuppressionClear();
      }

      const actionId = resolveGestureAction(sequence, settings, Boolean(linkUrl));
      if (actionId && SILENT_FEEDBACK_ACTIONS.has(actionId)) {
        stopTracking(false);
        const linkHost = linkUrl
          ? extractHostname(linkUrl)?.replace(/^www\./, '')
          : undefined;
        overlay.flashHud(
          formatGestureArrows(sequence),
          formatActionHudLabel(actionId, linkHost),
          trailSettings,
          releaseX,
          releaseY,
        );
        if (actionId === 'toggleFullscreen' && onToggleFullscreen) {
          onToggleFullscreen(downX, downY, downTarget);
        } else {
          onAction(actionId, linkUrl);
        }
        return;
      }

      stopTracking(true);
      if (actionId) {
        if (actionId === 'toggleFullscreen' && onToggleFullscreen) {
          onToggleFullscreen(downX, downY, downTarget);
        } else {
          onAction(actionId, linkUrl);
        }
      }
      return;
    }

    stopTracking(true);
    if (activated && releaseButton === 2) {
      suppressNextContextMenu = true;
      scheduleContextMenuSuppressionClear();
    }
  };

  const beginStrokeTracking = (event: MouseEvent, mode: 'pointer' | 'mouse'): void => {
    clearIdleCancelTimer();
    rockerTriggered = false;
    wheelTriggered = false;
    suppressNextAuxClick = false;
    if (suppressAuxClickTimer !== null) {
      window.clearTimeout(suppressAuxClickTimer);
      suppressAuxClickTimer = null;
    }
    resetWheelAccum();
    isTracking = true;
    trackingMode = mode;
    overlayStarted = false;
    startX = event.clientX;
    startY = event.clientY;
    lastClientX = event.clientX;
    lastClientY = event.clientY;
    startLinkUrl = extractSafeLinkUrl(event.target);
    startTarget = event.target;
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
    const trigger = getTriggerButtonMeta(settings.triggerButton);

    if (isPointerTriggerHeld || (isTracking && trackingMode === 'pointer')) {
      const heldMask = pointerTriggerMask || trigger.mask;
      if ((event.buttons & heldMask) !== 0) {
        event.stopPropagation();
      }
      return;
    }

    if (!isTracking || trackingMode !== 'mouse') return;

    // If the trigger button was released outside the viewport, end cleanly.
    if ((event.buttons & trigger.mask) === 0) {
      stopTracking(false);
      return;
    }

    event.stopPropagation();
    processTrackingMove(event.clientX, event.clientY);
  };

  const handleMouseUp = (event: MouseEvent): void => {
    const trigger = getTriggerButtonMeta(settings.triggerButton);
    if (!isTracking || trackingMode !== 'mouse' || event.button !== trigger.button) return;
    event.stopPropagation();
    finishTrackingStroke(trigger.button);
  };

  const handlePointerMove = (event: MouseEvent): void => {
    if (!isMousePointerEvent(event)) return;

    // Per Pointer Events spec, pressing/releasing a second button while another is held
    // arrives as `pointermove` with `button` set to the changed button instead of `pointerdown`.
    if (isPointerTriggerHeld) {
      event.stopPropagation();
      const heldButton = pointerTriggerButton ?? 2;
      const heldMask = pointerTriggerMask || 2;

      if (heldButton === 2 && settings.rockerGestures && event.button === 0 && (event.buttons & 2) !== 0) {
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

      if ((event.buttons & heldMask) === 0) {
        resetPointerHoldState();
        stopTracking(false);
        detachPointerHoldListenersIfIdle();
        resetWheelAccum();
        if (heldButton === 2) {
          scheduleRightDownClear();
          if (suppressNextContextMenu) {
            scheduleContextMenuSuppressionClear();
          }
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

    if (isTracking && trackingMode === 'pointer' && event.button === (pointerTriggerButton ?? 2)) {
      const releaseButton = event.button;
      event.stopPropagation();
      suppressCompatTriggerMouseUp(releaseButton);
      isPointerTriggerHeld = false;
      pointerTriggerButton = null;
      pointerTriggerMask = 0;
      isLeftChordPressed = false;
      finishTrackingStroke(releaseButton);
      detachPointerHoldListenersIfIdle();
      return;
    }

    const heldButton = pointerTriggerButton ?? 2;
    const heldMask = pointerTriggerMask || 2;
    if (isPointerTriggerHeld && (event.button === heldButton || (event.buttons & heldMask) === 0)) {
      event.stopPropagation();
      suppressCompatTriggerMouseUp(heldButton);
      isPointerTriggerHeld = false;
      pointerTriggerButton = null;
      pointerTriggerMask = 0;
      isLeftChordPressed = false;
      resetWheelAccum();
      if (heldButton === 2) {
        scheduleRightDownClear();
        if (suppressNextContextMenu) {
          scheduleContextMenuSuppressionClear();
        }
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

    if (event.button === 2) {
      markRightDownOnPage();
    }

    const trigger = getTriggerButtonMeta(settings.triggerButton);
    if (event.button !== trigger.button) return;

    // macOS/Linux emit `contextmenu` on down; allow a quick double right-click to open it.
    if (trigger.button === 2 && settings.doubleRightClickContextMenu) {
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
    isPointerTriggerHeld = true;
    pointerTriggerButton = trigger.button;
    pointerTriggerMask = trigger.mask;
    isLeftChordPressed = false;
    beginStrokeTracking(event, 'pointer');
  };

  const handleMouseDown = (event: MouseEvent): void => {
    if (!isContextValid()) {
      teardown();
      return;
    }

    const now = Date.now();
    const trigger = getTriggerButtonMeta(settings.triggerButton);
    // Skip compatibility mouse events generated right after a pointer event so
    // gestures, rockers, and double-right-click windows never fire twice.
    const isActivePointerTriggerDown =
      isPointerTriggerHeld && event.button === (pointerTriggerButton ?? trigger.button);
    const isRecentPointerRocker = now - lastPointerRockerTime < POINTER_MOUSE_DEDUP_MS;
    if (
      isPointerTriggerHeld ||
      isPointerLeftHeld ||
      (event.button === lastPointerDownButton && now - lastPointerDownTime < POINTER_MOUSE_DEDUP_MS) ||
      isRecentPointerRocker
    ) {
      if (isActivePointerTriggerDown) {
        if (trigger.button === 1 && !extractSafeLinkUrl(event.target)) {
          // Block browser middle-click autoscroll without disrupting plain middle-click on links.
          event.preventDefault();
        }
        event.stopPropagation();
      } else if (isRecentPointerRocker) {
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

    if (event.button === 2) {
      markRightDownOnPage();
    }

    if (event.button !== trigger.button) return;

    if (trigger.button === 2 && settings.doubleRightClickContextMenu) {
      if (now - lastRightDownTimestamp <= DOUBLE_RIGHT_CLICK_WINDOW_MS) {
        lastRightDownTimestamp = 0;
        suppressNextContextMenu = false;
        return;
      }
      lastRightDownTimestamp = now;
      suppressNextContextMenu = true;
    }

    if (trigger.button === 1 && !extractSafeLinkUrl(event.target)) {
      event.preventDefault();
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

  const handleAuxClick = (event: MouseEvent): void => {
    if (!suppressNextAuxClick || event.button !== 1) return;
    event.preventDefault();
    event.stopPropagation();
    suppressNextAuxClick = false;
  };

  const teardown = (): void => {
    resetPointerHoldState();
    stopTracking(false);
    detachPointerHoldListenersIfIdle();
    overlay.destroy();
    resetWheelAccum();
    clearRightDownState();
    clearSuppressionTimers();
    clearIdleCancelTimer();
    clearCompatTriggerMouseUpSuppression();
    window.removeEventListener('pointerdown', handlePointerDown, true);
    window.removeEventListener('mousedown', handleMouseDown, true);
    window.removeEventListener('mousemove', handleMouseMove, true);
    window.removeEventListener('pointerup', handleDeferredRightUp, true);
    window.removeEventListener('mouseup', handleDeferredRightUp, true);
    window.removeEventListener('pointerup', handleDeferredLeftUp, true);
    window.removeEventListener('mouseup', handleDeferredLeftUp, true);
    window.removeEventListener('pointerup', handleDeferredMiddleUp, true);
    window.removeEventListener('mouseup', handleDeferredMiddleUp, true);
    window.removeEventListener('wheel', handleWheel, true);
    window.removeEventListener('contextmenu', handleContextMenu, true);
    window.removeEventListener('click', handleClick, true);
    window.removeEventListener('auxclick', handleAuxClick, true);
    window.removeEventListener('pageshow', handlePageShow);
  };

  window.addEventListener('pointerdown', handlePointerDown, true);
  window.addEventListener('mousedown', handleMouseDown, true);
  window.addEventListener('contextmenu', handleContextMenu, true);
  window.addEventListener('click', handleClick, true);
  window.addEventListener('auxclick', handleAuxClick, true);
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
    showNotice(badge: string, label: string) {
      overlay.flashHud(badge, label, settings.trail);
    },
    teardown,
  };
}
