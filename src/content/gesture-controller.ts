import { extractHostname, isDomainExcluded } from '../core/domain-matcher';
import { GestureRecognizer, resolveGestureAction } from '../core/gesture-engine';
import {
  formatActionHudLabel,
  formatGestureArrows,
  type ActionId,
} from '../shared/actions';
import { DEFAULT_SETTINGS, type TrailcastSettings } from '../shared/defaults';
import { GestureOverlay } from './overlay';

const DOUBLE_RIGHT_CLICK_WINDOW_MS = 400;

export interface GestureControllerOptions {
  initialSettings?: TrailcastSettings;
  isContextValid?: () => boolean;
  onAction: (actionId: ActionId, linkUrl?: string) => void;
}

export interface GestureControllerHandle {
  updateSettings: (next: TrailcastSettings) => void;
  teardown: () => void;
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
  onAction,
}: GestureControllerOptions): GestureControllerHandle {
  let settings: TrailcastSettings = initialSettings;
  let recognizer = new GestureRecognizer(settings.sensitivity);
  const overlay = new GestureOverlay();

  let isTracking = false;
  let overlayStarted = false;
  let startX = 0;
  let startY = 0;
  let startLinkUrl: string | undefined;
  let rockerTriggered = false;
  let wheelTriggered = false;
  let suppressNextContextMenu = false;
  let suppressNextClick = false;
  let suppressResetTimer: number | null = null;
  let lastRightDownTimestamp = 0;

  const isActiveOnCurrentPage = (): boolean => {
    if (!settings.enabled) return false;
    return !isDomainExcluded(window.location.href, settings.excludedDomains);
  };

  const scheduleContextSuppressionClear = (): void => {
    if (suppressResetTimer !== null) {
      window.clearTimeout(suppressResetTimer);
    }
    suppressResetTimer = window.setTimeout(() => {
      suppressNextContextMenu = false;
      suppressNextClick = false;
      suppressResetTimer = null;
    }, 250);
  };

  const stopTracking = (fade = false): void => {
    if (!isTracking) return;
    const hadOverlay = overlayStarted;
    isTracking = false;
    overlayStarted = false;
    startLinkUrl = undefined;
    recognizer.reset();

    if (fade && hadOverlay) {
      overlay.fadeOut();
    } else {
      overlay.destroy();
    }

    window.removeEventListener('mousemove', handleMouseMove, true);
    window.removeEventListener('mouseup', handleMouseUp, true);
    window.removeEventListener('wheel', handleWheel, true);
    window.removeEventListener('keydown', handleKeyDown, true);
    window.removeEventListener('blur', handleWindowBlur, false);
    document.removeEventListener('visibilitychange', handleCancel, true);
  };

  const handleWheel = (event: WheelEvent): void => {
    if (!isTracking || !settings.wheelGestures || event.deltaY === 0) return;
    event.preventDefault();
    event.stopPropagation();

    wheelTriggered = true;
    overlayStarted = false;
    overlay.destroy();
    recognizer.reset();
    onAction(event.deltaY < 0 ? 'previousTab' : 'nextTab');
  };

  const handleCancel = (): void => {
    stopTracking(false);
  };

  const handleWindowBlur = (event: FocusEvent): void => {
    // Element blur events (e.g. an autofocused search box losing focus on first right-click)
    // travel through the capture phase on window; only cancel when the window itself blurs.
    if (event.target !== event.currentTarget) return;
    stopTracking(false);
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      stopTracking(false);
    }
  };

  const handleMouseMove = (event: MouseEvent): void => {
    if (!isTracking) return;

    // If right button was released outside the viewport, end cleanly
    if ((event.buttons & 2) === 0) {
      stopTracking(false);
      return;
    }

    const directionAdded = recognizer.move(event.clientX, event.clientY);

    if (recognizer.isActivated()) {
      if (!overlayStarted) {
        overlayStarted = true;
        // Start from the original mousedown point so the 12px deadzone leaves no visual gap.
        overlay.start(startX, startY, settings.trail);
      }
      overlay.addPoint(event.clientX, event.clientY);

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

  const handleMouseUp = (event: MouseEvent): void => {
    if (!isTracking || event.button !== 2) return;

    const sequence = recognizer.getSequence();
    const activated = recognizer.isActivated();
    const linkUrl = startLinkUrl;
    const hadRocker = rockerTriggered;
    const hadWheel = wheelTriggered;
    rockerTriggered = false;
    wheelTriggered = false;

    stopTracking(true);

    if (hadRocker || hadWheel) {
      suppressNextContextMenu = true;
      scheduleContextSuppressionClear();
      return;
    }

    if (activated && sequence) {
      // On Windows, `contextmenu` fires on mouseup; suppress it when a gesture ran.
      suppressNextContextMenu = true;
      scheduleContextSuppressionClear();

      const actionId = resolveGestureAction(sequence, settings, Boolean(linkUrl));
      if (actionId) {
        onAction(actionId, linkUrl);
      }
    } else if (activated) {
      suppressNextContextMenu = true;
      scheduleContextSuppressionClear();
    }
  };

  const handleMouseDown = (event: MouseEvent): void => {
    // Orphaned scripts from a previous Chrome extension reload lose runtime.id and
    // must detach immediately instead of rendering duplicate overlays.
    if (!isContextValid()) {
      teardown();
      return;
    }

    if (!isActiveOnCurrentPage()) return;

    // Rocker gestures: hold right + left click -> Back; hold left + right click -> Forward
    if (settings.rockerGestures) {
      if (isTracking && event.button === 0 && (event.buttons & 2) !== 0) {
        rockerTriggered = true;
        suppressNextClick = true;
        suppressNextContextMenu = true;
        stopTracking(false);
        scheduleContextSuppressionClear();
        onAction('historyBack');
        return;
      }

      if (event.button === 2 && (event.buttons & 1) !== 0) {
        suppressNextContextMenu = true;
        suppressNextClick = true;
        scheduleContextSuppressionClear();
        onAction('historyForward');
        return;
      }
    }

    if (event.button !== 2) return;

    // macOS/Linux emit `contextmenu` on mousedown; allow a quick double right-click to open it.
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

    rockerTriggered = false;
    wheelTriggered = false;
    isTracking = true;
    overlayStarted = false;
    startX = event.clientX;
    startY = event.clientY;
    startLinkUrl = extractSafeLinkUrl(event.target);
    recognizer = new GestureRecognizer(settings.sensitivity);
    recognizer.start(startX, startY);

    window.addEventListener('mousemove', handleMouseMove, true);
    window.addEventListener('mouseup', handleMouseUp, true);
    if (settings.wheelGestures) {
      window.addEventListener('wheel', handleWheel, { capture: true, passive: false });
    }
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleWindowBlur, false);
    document.addEventListener('visibilitychange', handleCancel, true);
  };

  const handleContextMenu = (event: MouseEvent): void => {
    if (!suppressNextContextMenu) return;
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
    stopTracking(false);
    overlay.destroy();
    if (suppressResetTimer !== null) {
      window.clearTimeout(suppressResetTimer);
      suppressResetTimer = null;
    }
    window.removeEventListener('mousedown', handleMouseDown, true);
    window.removeEventListener('contextmenu', handleContextMenu, true);
    window.removeEventListener('click', handleClick, true);
  };

  window.addEventListener('mousedown', handleMouseDown, true);
  window.addEventListener('contextmenu', handleContextMenu, true);
  window.addEventListener('click', handleClick, true);

  return {
    updateSettings(next: TrailcastSettings) {
      settings = next;
      if (!isTracking) {
        recognizer = new GestureRecognizer(next.sensitivity);
      }
    },
    teardown,
  };
}
