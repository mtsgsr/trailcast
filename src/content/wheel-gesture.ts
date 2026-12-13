import type { ActionId } from '../shared/actions';
import { WHEEL_SPEED_PRESETS, type TrailcastSettings } from '../shared/defaults';

const WHEEL_ACCUM_RESET_MS = 200;

export interface WheelGestureHandlerDeps {
  isContextValid: () => boolean;
  onInvalidated: () => void;
  getSettings: () => TrailcastSettings;
  isActiveOnCurrentPage: () => boolean;
  isBypassActive: (event: WheelEvent) => boolean;
  isTrackingRightButton: () => boolean;
  onWheelTriggered: () => void;
  onAction: (action: ActionId) => void;
}

/**
 * Handles right-click + scroll wheel tab switching with speed presets, cooldown pacing,
 * and direction-reversal accumulator reset.
 */
export function createWheelGestureHandler(deps: WheelGestureHandlerDeps) {
  let wheelDeltaAccum = 0;
  let lastWheelSwitchTimestamp = -Infinity;
  let lastWheelEventTimestamp = -Infinity;

  const resetAccum = (): void => {
    wheelDeltaAccum = 0;
    lastWheelEventTimestamp = -Infinity;
  };

  const handleWheel = (event: WheelEvent): void => {
    if (!deps.isContextValid()) {
      deps.onInvalidated();
      return;
    }

    const settings = deps.getSettings();
    if (
      deps.isBypassActive(event) ||
      !deps.isActiveOnCurrentPage() ||
      !settings.wheelGestures ||
      event.deltaY === 0
    ) {
      return;
    }

    if (!deps.isTrackingRightButton() && (event.buttons & 2) === 0) return;

    event.preventDefault();
    event.stopPropagation();
    deps.onWheelTriggered();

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
    deps.onAction(action);
  };

  const syncListener = (enabled: boolean): void => {
    window.removeEventListener('wheel', handleWheel, true);
    if (enabled) {
      window.addEventListener('wheel', handleWheel, { capture: true, passive: false });
    }
  };

  const teardown = (): void => {
    window.removeEventListener('wheel', handleWheel, true);
    resetAccum();
  };

  return {
    resetAccum,
    syncListener,
    teardown,
  };
}
