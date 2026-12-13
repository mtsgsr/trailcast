export function isMousePointerEvent(event: Event): boolean {
  if (!('pointerType' in event)) return true;
  const pointerType = (event as PointerEvent).pointerType;
  return !pointerType || pointerType === 'mouse';
}

export interface ButtonSuppression {
  isActive: () => boolean;
  arm: () => void;
  disarm: () => void;
  clearTimer: () => void;
  scheduleClear: () => void;
  awaitReleaseToClear: () => void;
  teardown: () => void;
}

const SUPPRESSION_CLEAR_DELAY_MS = 250;

/**
 * Manages temporary click / auxclick / contextmenu suppression across pointer and
 * compatibility mouse events, waiting for button release before scheduling expiry.
 */
export function createButtonSuppression(
  button: 0 | 1 | 2,
  onDeferredRelease?: () => void,
): ButtonSuppression {
  let active = false;
  let clearTimerId: number | null = null;

  const clearTimer = (): void => {
    if (clearTimerId !== null) {
      window.clearTimeout(clearTimerId);
      clearTimerId = null;
    }
  };

  const scheduleClear = (): void => {
    clearTimer();
    clearTimerId = window.setTimeout(() => {
      active = false;
      clearTimerId = null;
    }, SUPPRESSION_CLEAR_DELAY_MS);
  };

  const handleDeferredUp = (event: MouseEvent): void => {
    if (!isMousePointerEvent(event) || event.button !== button) return;
    window.removeEventListener('pointerup', handleDeferredUp, true);
    window.removeEventListener('mouseup', handleDeferredUp, true);
    onDeferredRelease?.();
    scheduleClear();
  };

  const awaitReleaseToClear = (): void => {
    clearTimer();
    window.removeEventListener('pointerup', handleDeferredUp, true);
    window.removeEventListener('mouseup', handleDeferredUp, true);
    window.addEventListener('pointerup', handleDeferredUp, true);
    window.addEventListener('mouseup', handleDeferredUp, true);
  };

  const teardown = (): void => {
    clearTimer();
    window.removeEventListener('pointerup', handleDeferredUp, true);
    window.removeEventListener('mouseup', handleDeferredUp, true);
  };

  return {
    isActive: () => active,
    arm: () => {
      active = true;
    },
    disarm: () => {
      active = false;
    },
    clearTimer,
    scheduleClear,
    awaitReleaseToClear,
    teardown,
  };
}
