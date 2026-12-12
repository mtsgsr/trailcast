const RESTRICTED_PROTOCOLS = new Set([
  'chrome:',
  'chrome-extension:',
  'edge:',
  'about:',
  'moz-extension:',
  'view-source:',
  'devtools:',
  'brave:',
  'opera:',
  'vivaldi:',
]);

const RESTRICTED_WEB_HOSTS = new Set([
  'chromewebstore.google.com',
  'addons.mozilla.org',
  'microsoftedge.microsoft.com',
]);

export function extractHostname(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function normalizeDomainInput(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;

  // Strip scheme if user pasted a full URL, plus wildcard prefix and trailing path
  const withoutScheme = trimmed.replace(/^https?:\/\//, '');
  const hostPart = withoutScheme.split('/')[0]?.split('?')[0]?.split('#')[0] ?? '';
  const withoutPort = hostPart.replace(/:\d+$/, '');
  const normalized = withoutPort.replace(/^\*\./, '').replace(/^www\./, '');

  // Basic hostname check: labels of [a-z0-9-] separated by dots (or localhost)
  const hostnamePattern = /^(localhost|([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})$/;
  if (!hostnamePattern.test(normalized)) {
    return null;
  }

  return normalized;
}

export function isDomainExcluded(url: string, excludedDomains: readonly string[]): boolean {
  if (!excludedDomains.length) return false;
  const hostname = extractHostname(url);
  if (!hostname) return false;

  return excludedDomains.some((domain) => {
    const target = domain.toLowerCase();
    return hostname === target || hostname.endsWith(`.${target}`);
  });
}

export function isRestrictedBrowserUrl(url: string | undefined): boolean {
  if (!url) return true;

  try {
    const parsed = new URL(url);
    if (RESTRICTED_PROTOCOLS.has(parsed.protocol)) {
      return true;
    }

    const host = parsed.hostname.toLowerCase();
    if (RESTRICTED_WEB_HOSTS.has(host)) {
      return true;
    }

    if (host === 'chrome.google.com' && parsed.pathname.startsWith('/webstore')) {
      return true;
    }

    return false;
  } catch {
    return true;
  }
}

export function isInjectableTab(tab: {
  id?: number;
  url?: string;
  discarded?: boolean;
}): tab is { id: number; url: string; discarded?: boolean } {
  if (typeof tab.id !== 'number' || tab.discarded || !tab.url) {
    return false;
  }
  return extractHostname(tab.url) !== null && !isRestrictedBrowserUrl(tab.url);
}

export type ToggleSiteExclusionResult =
  | { changed: false }
  | { changed: true; domain: string; paused: boolean; excludedDomains: string[] };

export function toggleSiteExclusion(
  url: string | undefined,
  excludedDomains: readonly string[],
): ToggleSiteExclusionResult {
  if (!url || isRestrictedBrowserUrl(url)) {
    return { changed: false };
  }

  const rawHostname = extractHostname(url);
  if (!rawHostname) {
    return { changed: false };
  }

  const domain = normalizeDomainInput(rawHostname) ?? rawHostname;
  const currentlyExcluded = isDomainExcluded(url, excludedDomains);

  if (currentlyExcluded) {
    return {
      changed: true,
      domain,
      paused: false,
      excludedDomains: excludedDomains.filter(
        (item) =>
          !(
            domain === item ||
            domain.endsWith(`.${item}`) ||
            rawHostname === item ||
            rawHostname.endsWith(`.${item}`)
          ),
      ),
    };
  }

  return {
    changed: true,
    domain,
    paused: true,
    excludedDomains: [...excludedDomains, domain],
  };
}
