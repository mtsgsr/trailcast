import { browser } from 'wxt/browser';
import { attachGestureController } from '@/src/content/gesture-controller';
import type { ActionId } from '@/src/shared/actions';
import type { TrailcastMessage } from '@/src/shared/messages';
import { loadSettings, subscribeSettings } from '@/src/shared/storage';

const TEARDOWN_EVENT = 'trailcast:teardown';

function dispatchAction(actionId: ActionId, linkUrl?: string): void {
  if (actionId === 'scrollTop') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (actionId === 'scrollBottom') {
    const scrollHeight = Math.max(
      document.documentElement?.scrollHeight ?? 0,
      document.body?.scrollHeight ?? 0,
    );
    window.scrollTo({ top: scrollHeight, behavior: 'smooth' });
    return;
  }

  const message: TrailcastMessage = {
    type: 'EXECUTE_ACTION',
    actionId,
    ...(linkUrl ? { linkUrl } : {}),
  };
  void browser.runtime.sendMessage(message).catch(() => {
    // Ignore transient disconnect when background worker is restarting
  });
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',

  main(ctx) {
    // `document` is shared across Chrome isolated worlds whereas `window` is isolated per world,
    // so dispatching on `document` cleanly detaches any older Trailcast instance on extension update.
    document.dispatchEvent(new CustomEvent(TEARDOWN_EVENT));

    const controller = attachGestureController({
      isContextValid: () => Boolean(browser.runtime?.id),
      onAction: dispatchAction,
    });

    void loadSettings().then((loaded) => controller.updateSettings(loaded));
    const unsubscribeSettings = subscribeSettings((updated) =>
      controller.updateSettings(updated),
    );

    const teardown = (): void => {
      controller.teardown();
      document.removeEventListener(TEARDOWN_EVENT, teardown);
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
