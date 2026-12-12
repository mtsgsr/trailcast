import type { TrailcastSettings } from '../shared/defaults';
import { isDomainExcluded, isRestrictedBrowserUrl } from './domain-matcher';

export interface ToolbarBadgeState {
  text: string;
  color: string;
  title: string;
}

export function resolveToolbarBadge(
  url: string | undefined,
  settings: TrailcastSettings,
): ToolbarBadgeState {
  if (!settings.enabled) {
    return {
      text: 'OFF',
      color: '#71717A',
      title: 'Trailcast (Paused globally)',
    };
  }

  if (url && !isRestrictedBrowserUrl(url) && isDomainExcluded(url, settings.excludedDomains)) {
    return {
      text: '||',
      color: '#D97706',
      title: 'Trailcast (Paused on this site)',
    };
  }

  return {
    text: '',
    color: '#E11D48',
    title: 'Trailcast',
  };
}
