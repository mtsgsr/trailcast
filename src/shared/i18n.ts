import enMessages from '../../public/_locales/en/messages.json';

export type MessageKey = keyof typeof enMessages;

interface BrowserI18nApi {
  getMessage?: (key: string, substitutions?: string | string[]) => string;
}

function getNativeI18nApi(): BrowserI18nApi | undefined {
  const scope = globalThis as {
    chrome?: { i18n?: BrowserI18nApi };
    browser?: { i18n?: BrowserI18nApi };
  };
  return scope.browser?.i18n ?? scope.chrome?.i18n;
}

/**
 * Resolves localized copy through the WebExtension `i18n.getMessage` API,
 * falling back to `public/_locales/en/messages.json` in tests or non-extension runtimes.
 */
export function t(key: MessageKey, ...substitutions: string[]): string {
  const nativeI18n = getNativeI18nApi();
  if (typeof nativeI18n?.getMessage === 'function') {
    const localized = nativeI18n.getMessage(
      key,
      substitutions.length > 0 ? substitutions : undefined,
    );
    if (localized) {
      return localized;
    }
  }

  const template = enMessages[key].message;
  if (substitutions.length === 0) {
    return template;
  }

  return template.replace(/\$([1-9])/g, (_match, indexStr: string) => {
    const index = Number(indexStr) - 1;
    return substitutions[index] ?? '';
  });
}
