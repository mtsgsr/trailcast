import type { TrailcastSettings } from '../shared/defaults';
import { t } from '../shared/i18n';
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
      title: t('badgeTitlePausedGlobal'),
    };
  }

  if (url && !isRestrictedBrowserUrl(url) && isDomainExcluded(url, settings.excludedDomains)) {
    return {
      text: '||',
      color: '#D97706',
      title: t('badgeTitlePausedSite'),
    };
  }

  return {
    text: '',
    color: '#E11D48',
    title: t('badgeTitleActive'),
  };
}
