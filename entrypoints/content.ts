import { browser } from 'wxt/browser';
import { copyTextToClipboard, formatMarkdownLink } from '@/src/content/clipboard';
import { attachGestureController } from '@/src/content/gesture-controller';
import { tryToggleElementFullscreen } from '@/src/content/fullscreen';
import { getScrollBehavior } from '@/src/content/scroll';
import type { ActionId } from '@/src/shared/actions';
import {
  isPingMessage,
  isShowHudNoticeMessage,
  type ActionSource,
  type TrailcastMessage,
} from '@/src/shared/messages';
import { loadSettings, subscribeSettings } from '@/src/shared/storage';

const TEARDOWN_EVENT = 'trailcast:teardown';

function dispatchAction(
  actionId: ActionId,
  linkUrl?: string,
  source?: ActionSource,
  getPageUrl: () => string = () => window.location.href,
): void {
  if (actionId === 'scrollTop') {
    window.scrollTo({ top: 0, behavior: getScrollBehavior() });
    return;
  }

  if (actionId === 'scrollBottom') {
    const scrollHeight = Math.max(
      document.documentElement?.scrollHeight ?? 0,
      document.body?.scrollHeight ?? 0,
    );
    window.scrollTo({ top: scrollHeight, behavior: getScrollBehavior() });
    return;
  }

  if (actionId === 'scrollPageUp') {
    window.scrollBy({
      top: -Math.round(window.innerHeight * 0.85),
      behavior: getScrollBehavior(),
    });
    return;
  }

  if (actionId === 'scrollPageDown') {
    window.scrollBy({
      top: Math.round(window.innerHeight * 0.85),
      behavior: getScrollBehavior(),
    });
    return;
  }

  if (actionId === 'copyUrl') {
    void copyTextToClipboard(getPageUrl());
    return;
  }

  if (actionId === 'copyLinkUrl') {
    if (linkUrl) {
      void copyTextToClipboard(linkUrl);
    }
    return;
  }

  if (actionId === 'copyMarkdownLink') {
    void copyTextToClipboard(formatMarkdownLink(document.title, getPageUrl()));
    return;
  }

  const message: TrailcastMessage = {
    type: 'EXECUTE_ACTION',
    actionId,
    ...(linkUrl ? { linkUrl } : {}),
    ...(source ? { source } : {}),
  };
  void browser.runtime.sendMessage(message).catch(() => {
    // Ignore transient disconnect when background worker is restarting
  });
}

function resolveInitialTopOrigin(): string | null {
  if (window.self === window.top) return null;
  const origins = window.location.ancestorOrigins;
  if (origins && origins.length > 0) {
    return origins[origins.length - 1] ?? null;
  }
  return null;
}

export default defineContentScript({
  matches: ['<all_urls>'],
  allFrames: true,
  runAt: 'document_start',

  main(ctx) {
    // `document` is shared across isolated worlds whereas `window` is isolated per world,
    // so dispatching on `document` cleanly detaches any older Trailcast instance on extension update.
    document.dispatchEvent(new CustomEvent(TEARDOWN_EVENT));

    let topPageUrl: string | null = resolveInitialTopOrigin();

    if (window.self !== window.top) {
      void browser.runtime
        .sendMessage({ type: 'GET_TAB_URL' })
        .then((response: unknown) => {
          if (typeof response === 'string') {
            topPageUrl = response;
          }
        })
        .catch(() => {
          // Keep ancestorOrigins fallback if background is temporarily unavailable
        });
    }

    const controller = attachGestureController({
      isContextValid: () => Boolean(browser.runtime?.id),
      getTopPageUrl: () => topPageUrl,
      onAction: (actionId, linkUrl) =>
        dispatchAction(actionId, linkUrl, undefined, () => topPageUrl ?? window.location.href),
      onWheelAction: (actionId) => dispatchAction(actionId, undefined, 'wheel'),
      onToggleFullscreen: (startX, startY, startTarget) => {
        tryToggleElementFullscreen(startX, startY, startTarget, () =>
          dispatchAction('toggleFullscreen'),
        );
      },
    });

    void loadSettings().then((loaded) => controller.updateSettings(loaded));
    const unsubscribeSettings = subscribeSettings((updated) =>
      controller.updateSettings(updated),
    );

    const handleRuntimeMessage = (
      message: unknown,
      _sender: unknown,
      sendResponse: (response?: unknown) => void,
    ): void => {
      if (isPingMessage(message)) {
        sendResponse({ ok: true });
        return;
      }

      if (isShowHudNoticeMessage(message) && window.self === window.top) {
        controller.showNotice(message.badge, message.label);
      }
    };

    browser.runtime.onMessage.addListener(handleRuntimeMessage);

    const teardown = (): void => {
      controller.teardown();
      document.removeEventListener(TEARDOWN_EVENT, teardown);
      try {
        browser.runtime.onMessage.removeListener(handleRuntimeMessage);
      } catch {
        // Ignore if extension context was already invalidated
      }
      try {
        unsubscribeSettings();
      } catch {
        // Ignore if extension context was already invalidated
      }
    };

    document.addEventListener(TEARDOWN_EVENT, teardown);
    ctx.onInvalidated(teardown);
  },
});
