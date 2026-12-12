import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t, type MessageKey } from './i18n';

interface LocaleEntry {
  message: string;
}

function readLocale(locale: string): Record<string, LocaleEntry> {
  const filePath = path.resolve(process.cwd(), 'public', '_locales', locale, 'messages.json');
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, LocaleEntry>;
}

function extractPlaceholders(message: string): string[] {
  return [...new Set(message.match(/\$[1-9]/g) ?? [])].sort();
}

describe('i18n locale bundles & helper', () => {
  const originalChrome = (globalThis as { chrome?: unknown }).chrome;

  afterEach(() => {
    (globalThis as { chrome?: unknown }).chrome = originalChrome;
  });

  it('keeps identical valid keys and placeholders across en and pt_BR locales', () => {
    const en = readLocale('en');
    const ptBr = readLocale('pt_BR');

    const enKeys = Object.keys(en).sort();
    const ptKeys = Object.keys(ptBr).sort();

    expect(enKeys.length).toBeGreaterThan(0);
    expect(ptKeys).toEqual(enKeys);

    for (const key of enKeys) {
      expect(key).toMatch(/^[A-Za-z0-9_]+$/);
      expect(en[key]?.message.trim().length).toBeGreaterThan(0);
      expect(ptBr[key]?.message.trim().length).toBeGreaterThan(0);
      expect(extractPlaceholders(ptBr[key]!.message)).toEqual(
        extractPlaceholders(en[key]!.message),
      );
    }
  });

  it('substitutes positional arguments in fallback mode when browser.i18n is absent', () => {
    (globalThis as { chrome?: unknown }).chrome = undefined;

    expect(t('noticePausedOnSite' as MessageKey, 'excalidraw.com')).toBe(
      'Paused on excalidraw.com',
    );
    expect(t('gesturesClearAria' as MessageKey, 'Close Tab')).toBe('Clear Close Tab gesture');
  });

  it('delegates to chrome.i18n.getMessage when available', () => {
    const getMessage = vi.fn().mockReturnValue('Pausado em excalidraw.com');
    (globalThis as { chrome?: unknown }).chrome = { i18n: { getMessage } };

    expect(t('noticePausedOnSite' as MessageKey, 'excalidraw.com')).toBe(
      'Pausado em excalidraw.com',
    );
    expect(getMessage).toHaveBeenCalledWith('noticePausedOnSite', ['excalidraw.com']);
  });
});
