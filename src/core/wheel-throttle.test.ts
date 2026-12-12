import { describe, expect, it } from 'vitest';
import { createWheelSwitchThrottle } from './wheel-throttle';

describe('createWheelSwitchThrottle', () => {
  it('blocks rapid consecutive switches in the same window across different tabs and resets after cooldown', () => {
    const throttle = createWheelSwitchThrottle(170);

    // Tab 1 emits first switch
    expect(throttle.shouldAllow(1, 1000)).toBe(true);
    // Remaining events from the same physical notch land on Tab 2 within 16-80ms -> blocked
    expect(throttle.shouldAllow(1, 1016)).toBe(false);
    expect(throttle.shouldAllow(1, 1169)).toBe(false);

    // Next notch after cooldown expires -> allowed
    expect(throttle.shouldAllow(1, 1170)).toBe(true);
    expect(throttle.shouldAllow(1, 1250)).toBe(false);
  });

  it('tracks cooldowns independently per browser window', () => {
    const throttle = createWheelSwitchThrottle(170);

    expect(throttle.shouldAllow(10, 1000)).toBe(true);
    expect(throttle.shouldAllow(20, 1010)).toBe(true);
    expect(throttle.shouldAllow(10, 1050)).toBe(false);
    expect(throttle.shouldAllow(20, 1050)).toBe(false);
  });

  it('honors per-call cooldownMs overrides dynamically without recreating the throttle', () => {
    const throttle = createWheelSwitchThrottle(110);

    expect(throttle.shouldAllow(1, 1000, 60)).toBe(true);
    expect(throttle.shouldAllow(1, 1050, 60)).toBe(false);
    expect(throttle.shouldAllow(1, 1060, 60)).toBe(true);

    expect(throttle.shouldAllow(1, 1200, 200)).toBe(false);
    expect(throttle.shouldAllow(1, 1260, 200)).toBe(true);
  });
});
