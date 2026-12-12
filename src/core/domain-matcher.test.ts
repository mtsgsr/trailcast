import { describe, expect, it } from 'vitest';
import {
  extractHostname,
  isDomainExcluded,
  isInjectableTab,
  isRestrictedBrowserUrl,
  normalizeDomainInput,
  resolveParentUrl,
  resolveSiteRootUrl,
  toggleSiteExclusion,
} from './domain-matcher';

describe('extractHostname', () => {
  it('extracts lowercase hostname from http and https URLs', () => {
    expect(extractHostname('https://www.Figma.com/file/123')).toBe('www.figma.com');
    expect(extractHostname('http://localhost:3000/dashboard')).toBe('localhost');
  });

  it('returns null for invalid or non-web URLs', () => {
    expect(extractHostname('chrome://settings')).toBeNull();
    expect(extractHostname('about:config')).toBeNull();
    expect(extractHostname('not a url')).toBeNull();
  });
});

describe('normalizeDomainInput', () => {
  it('strips protocols, paths, wildcards, and www prefix', () => {
    expect(normalizeDomainInput('  https://www.Figma.com/design/abc  ')).toBe('figma.com');
    expect(normalizeDomainInput('*.maps.google.com/')).toBe('maps.google.com');
    expect(normalizeDomainInput('EXAMPLE.ORG')).toBe('example.org');
  });

  it('rejects empty or invalid domain strings', () => {
    expect(normalizeDomainInput('')).toBeNull();
    expect(normalizeDomainInput('   ')).toBeNull();
    expect(normalizeDomainInput('not a valid domain!')).toBeNull();
  });
});

describe('isDomainExcluded', () => {
  it('matches exact domain and subdomains without false-positive suffix matches', () => {
    const excluded = ['figma.com', 'maps.google.com'];

    expect(isDomainExcluded('https://figma.com/files', excluded)).toBe(true);
    expect(isDomainExcluded('https://app.figma.com/board', excluded)).toBe(true);
    expect(isDomainExcluded('https://maps.google.com/maps', excluded)).toBe(true);
    expect(isDomainExcluded('https://notfigma.com/', excluded)).toBe(false);
    expect(isDomainExcluded('https://google.com/', excluded)).toBe(false);
  });

  it('returns false for non-web URLs or empty lists', () => {
    expect(isDomainExcluded('https://figma.com', [])).toBe(false);
    expect(isDomainExcluded('chrome://settings', ['figma.com'])).toBe(false);
  });
});

describe('isRestrictedBrowserUrl', () => {
  it('identifies internal browser pages and extension stores as restricted', () => {
    expect(isRestrictedBrowserUrl(undefined)).toBe(true);
    expect(isRestrictedBrowserUrl('')).toBe(true);
    expect(isRestrictedBrowserUrl('chrome://settings')).toBe(true);
    expect(isRestrictedBrowserUrl('edge://flags')).toBe(true);
    expect(isRestrictedBrowserUrl('about:config')).toBe(true);
    expect(isRestrictedBrowserUrl('chrome-extension://abcdef/popup.html')).toBe(true);
    expect(isRestrictedBrowserUrl('moz-extension://1234/options.html')).toBe(true);
    expect(isRestrictedBrowserUrl('view-source:https://example.com')).toBe(true);
    expect(isRestrictedBrowserUrl('https://chromewebstore.google.com/detail/xyz')).toBe(true);
    expect(isRestrictedBrowserUrl('https://chrome.google.com/webstore/category/extensions')).toBe(true);
    expect(isRestrictedBrowserUrl('https://addons.mozilla.org/en-US/firefox/')).toBe(true);
  });

  it('allows regular web pages', () => {
    expect(isRestrictedBrowserUrl('https://example.com')).toBe(false);
    expect(isRestrictedBrowserUrl('http://localhost:5173')).toBe(false);
    expect(isRestrictedBrowserUrl('file:///C:/Users/demo/index.html')).toBe(false);
  });
});

describe('isInjectableTab', () => {
  it('returns true for loaded http and https tabs with a numeric id', () => {
    expect(isInjectableTab({ id: 1, url: 'https://example.com/docs', discarded: false })).toBe(true);
    expect(isInjectableTab({ id: 42, url: 'http://localhost:3000/' })).toBe(true);
  });

  it('returns false for missing id, discarded tabs, missing url, restricted urls, or file urls', () => {
    expect(isInjectableTab({ url: 'https://example.com' })).toBe(false);
    expect(isInjectableTab({ id: 1, url: 'https://example.com', discarded: true })).toBe(false);
    expect(isInjectableTab({ id: 1 })).toBe(false);
    expect(isInjectableTab({ id: 1, url: 'chrome://settings' })).toBe(false);
    expect(isInjectableTab({ id: 1, url: 'about:config' })).toBe(false);
    expect(isInjectableTab({ id: 1, url: 'https://chromewebstore.google.com/detail/xyz' })).toBe(
      false,
    );
    expect(isInjectableTab({ id: 1, url: 'https://addons.mozilla.org/en-US/firefox/' })).toBe(
      false,
    );
    expect(isInjectableTab({ id: 1, url: 'file:///C:/Users/demo/index.html' })).toBe(false);
  });
});

describe('toggleSiteExclusion', () => {
  it('adds normalized hostname when site is not excluded', () => {
    expect(toggleSiteExclusion('https://www.Excalidraw.com/board', ['figma.com'])).toEqual({
      changed: true,
      domain: 'excalidraw.com',
      paused: true,
      excludedDomains: ['figma.com', 'excalidraw.com'],
    });
  });

  it('removes exact or parent-matching domains when resuming site', () => {
    expect(toggleSiteExclusion('https://app.figma.com/file/1', ['figma.com', 'miro.com'])).toEqual({
      changed: true,
      domain: 'app.figma.com',
      paused: false,
      excludedDomains: ['miro.com'],
    });
  });

  it('returns changed: false for empty or restricted browser URLs', () => {
    expect(toggleSiteExclusion(undefined, [])).toEqual({ changed: false });
    expect(toggleSiteExclusion('chrome://settings', [])).toEqual({ changed: false });
  });
});

describe('resolveSiteRootUrl', () => {
  it('returns the origin root for deep paths, queries, hashes, and custom ports', () => {
    expect(resolveSiteRootUrl('https://shop.example.com/market/products/notebook')).toBe(
      'https://shop.example.com/',
    );
    expect(resolveSiteRootUrl('https://shop.example.com/market?q=1#top')).toBe(
      'https://shop.example.com/',
    );
    expect(resolveSiteRootUrl('https://shop.example.com/?q=1')).toBe(
      'https://shop.example.com/',
    );
    expect(resolveSiteRootUrl('http://localhost:3000/dashboard/settings')).toBe(
      'http://localhost:3000/',
    );
  });

  it('returns null when already at the root or when URL is non-web or invalid', () => {
    expect(resolveSiteRootUrl('https://shop.example.com/')).toBeNull();
    expect(resolveSiteRootUrl('chrome://extensions')).toBeNull();
    expect(resolveSiteRootUrl('about:blank')).toBeNull();
    expect(resolveSiteRootUrl('')).toBeNull();
    expect(resolveSiteRootUrl(undefined)).toBeNull();
  });
});

describe('resolveParentUrl', () => {
  it('steps up one path segment at a time and strips queries and hashes', () => {
    expect(resolveParentUrl('https://github.com/mtsgsr/trailcast/issues/12')).toBe(
      'https://github.com/mtsgsr/trailcast/issues/',
    );
    expect(resolveParentUrl('https://github.com/mtsgsr/trailcast/issues/')).toBe(
      'https://github.com/mtsgsr/trailcast/',
    );
    expect(resolveParentUrl('https://github.com/mtsgsr/')).toBe('https://github.com/');
    expect(resolveParentUrl('https://shop.example.com/market/item?color=red#reviews')).toBe(
      'https://shop.example.com/market/',
    );
    expect(resolveParentUrl('https://shop.example.com/?q=1')).toBe('https://shop.example.com/');
  });

  it('returns null when already at a clean root or on non-web URLs', () => {
    expect(resolveParentUrl('https://shop.example.com/')).toBeNull();
    expect(resolveParentUrl('chrome://settings')).toBeNull();
    expect(resolveParentUrl('')).toBeNull();
    expect(resolveParentUrl(undefined)).toBeNull();
  });
});
