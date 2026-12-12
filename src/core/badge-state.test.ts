import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../shared/defaults';
import { resolveToolbarBadge } from './badge-state';

describe('resolveToolbarBadge', () => {
  it('returns OFF badge when gestures are globally disabled', () => {
    expect(
      resolveToolbarBadge('https://example.com', { ...DEFAULT_SETTINGS, enabled: false }),
    ).toEqual({
      text: 'OFF',
      color: '#71717A',
      title: 'Trailcast (Paused globally)',
    });
  });

  it('returns amber || badge when active tab matches excluded domains', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      excludedDomains: ['excalidraw.com'],
    };

    expect(resolveToolbarBadge('https://excalidraw.com/board', settings)).toEqual({
      text: '||',
      color: '#D97706',
      title: 'Trailcast (Paused on this site)',
    });
    expect(resolveToolbarBadge('https://app.excalidraw.com/', settings)).toEqual({
      text: '||',
      color: '#D97706',
      title: 'Trailcast (Paused on this site)',
    });
  });

  it('returns empty badge text for active sites and restricted browser URLs', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      excludedDomains: ['excalidraw.com'],
    };

    expect(resolveToolbarBadge('https://github.com/mtsgsr/trailcast', settings)).toEqual({
      text: '',
      color: '#E11D48',
      title: 'Trailcast',
    });
    expect(resolveToolbarBadge('chrome://settings', settings)).toEqual({
      text: '',
      color: '#E11D48',
      title: 'Trailcast',
    });
  });
});
