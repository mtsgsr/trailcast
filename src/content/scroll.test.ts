import { afterEach, describe, expect, it, vi } from 'vitest';
import { getScrollBehavior } from './scroll';

describe('getScrollBehavior', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns auto when prefers-reduced-motion is reduce', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });

    expect(getScrollBehavior()).toBe('auto');
  });

  it('returns smooth when prefers-reduced-motion does not match', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });

    expect(getScrollBehavior()).toBe('smooth');
  });
});
