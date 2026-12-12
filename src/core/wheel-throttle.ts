export const DEFAULT_WHEEL_SWITCH_COOLDOWN_MS = 110;

/**
 * Window-scoped cooldown for wheel tab switching so a single physical scroll notch
 * does not overshoot across multiple tabs as newly activated pages receive trailing wheel ticks.
 */
export function createWheelSwitchThrottle(
  defaultCooldownMs = DEFAULT_WHEEL_SWITCH_COOLDOWN_MS,
): {
  shouldAllow: (windowId: number, now?: number, cooldownMs?: number) => boolean;
} {
  const lastSwitchByWindow = new Map<number, number>();

  return {
    shouldAllow(
      windowId: number,
      now = Date.now(),
      cooldownMs = defaultCooldownMs,
    ): boolean {
      const last = lastSwitchByWindow.get(windowId);
      if (last !== undefined && now - last < cooldownMs) {
        return false;
      }
      lastSwitchByWindow.set(windowId, now);
      return true;
    },
  };
}
