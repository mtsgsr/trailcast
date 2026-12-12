const MIN_VIDEO_WIDTH = 100;
const MIN_VIDEO_HEIGHT = 60;
const MAX_CONTAINER_HOPS = 8;
const MAX_SHADOW_DEPTH = 4;

const EXCLUDED_BUTTON_HINT_RE =
  /theater|theatre|cinema|miniplayer|mini-player|picture-in-picture|\bpip\b/i;
const FULLSCREEN_LABEL_RE =
  /\b(full\s?screen|tela\s+cheia|pantalla\s+completa|plein\s+[eé]cran|vollbild|schermo\s+intero)\b/i;
const FULLSCREEN_ATTR_RE = /fullscreen/i;

export type FullscreenVideoAction =
  | { type: 'button'; button: HTMLElement }
  | { type: 'video'; video: HTMLVideoElement };

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends Element {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

function getElementStackAtPoint(x: number, y: number, doc: Document): Element[] {
  if (typeof doc.elementsFromPoint !== 'function') return [];

  const collected: Element[] = [];
  const seen = new Set<Element>();

  const collectFromRoot = (
    root: { elementsFromPoint?: (px: number, py: number) => Element[] },
    depth: number,
  ): void => {
    if (depth > MAX_SHADOW_DEPTH || typeof root.elementsFromPoint !== 'function') return;
    const elements = root.elementsFromPoint(x, y);
    for (const el of elements) {
      if (!seen.has(el)) {
        seen.add(el);
        collected.push(el);
      }
      if (el.shadowRoot) {
        collectFromRoot(el.shadowRoot, depth + 1);
      }
    }
  };

  collectFromRoot(doc, 0);
  return collected;
}

function isCandidateVideo(el: Element): el is HTMLVideoElement {
  if (el.tagName !== 'VIDEO') return false;
  const video = el as HTMLVideoElement;

  const rect = video.getBoundingClientRect();
  if (rect.width < MIN_VIDEO_WIDTH || rect.height < MIN_VIDEO_HEIGHT) {
    return false;
  }

  const style = window.getComputedStyle(video);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    Number.parseFloat(style.opacity || '1') <= 0
  ) {
    return false;
  }

  return (
    video.readyState > 0 ||
    Boolean(video.currentSrc || video.getAttribute('src') || video.querySelector('source'))
  );
}

function getParentAcrossShadow(el: Element): Element | null {
  if (el.parentElement) return el.parentElement;
  const root = el.getRootNode?.();
  if (root && typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot) {
    return root.host;
  }
  return null;
}

function isPlayerFullscreenButton(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if ((el as HTMLButtonElement).disabled || el.hasAttribute('hidden')) return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;

  const labelHints = [
    el.getAttribute('aria-label') ?? '',
    el.getAttribute('title') ?? '',
    el.getAttribute('data-tooltip-title') ?? '',
  ].join(' ');

  const attrHints = [
    el.className,
    el.id,
    el.getAttribute('data-a-target') ?? '',
    el.getAttribute('data-testid') ?? '',
    el.getAttribute('data-plyr') ?? '',
  ].join(' ');

  const combined = `${labelHints} ${attrHints}`;
  if (EXCLUDED_BUTTON_HINT_RE.test(combined)) return false;

  return FULLSCREEN_LABEL_RE.test(labelHints) || FULLSCREEN_ATTR_RE.test(attrHints);
}

/**
 * Walks up from a custom-UI `<video>` to find the player's own fullscreen button.
 * Returning after the innermost tight player wrapper stops us from climbing out
 * to fixed-size layout shells (e.g. YouTube's outer `<ytd-player>`).
 */
function findPlayerFullscreenButton(video: HTMLVideoElement, doc: Document): HTMLElement | null {
  if (video.controls) return null;

  const videoRect = video.getBoundingClientRect();
  let current = getParentAcrossShadow(video);

  for (let hop = 0; hop < MAX_CONTAINER_HOPS && current; hop++) {
    if (current === doc.body || current === doc.documentElement) break;

    const rect = current.getBoundingClientRect();
    if (
      rect.width > videoRect.width * 1.35 + 60 ||
      rect.height > videoRect.height * 1.4 + 80
    ) {
      break;
    }

    const fitsVideoTightly =
      rect.width > 0 &&
      rect.height > 0 &&
      rect.width <= videoRect.width * 1.08 + 24 &&
      rect.height <= videoRect.height * 1.1 + 48 &&
      rect.left <= videoRect.left + 8 &&
      rect.right >= videoRect.right - 8 &&
      rect.top <= videoRect.top + 8 &&
      rect.bottom >= videoRect.bottom - 8;

    if (fitsVideoTightly) {
      const buttons = current.querySelectorAll('button, [role="button"]');
      for (const candidate of buttons) {
        if (isPlayerFullscreenButton(candidate)) {
          return candidate;
        }
      }
    }

    current = getParentAcrossShadow(current);
  }

  return null;
}

/**
 * Finds the best fullscreen action for a video started under `(x, y)`: either the
 * player's own fullscreen button (preserving custom UI and responsive video sizing)
 * or the `<video>` element directly.
 */
export function findFullscreenVideoAction(
  x: number,
  y: number,
  target?: EventTarget | null,
  doc: Document = document,
): FullscreenVideoAction | null {
  const stack = getElementStackAtPoint(x, y, doc);
  for (const el of stack) {
    if (isCandidateVideo(el)) {
      const button = findPlayerFullscreenButton(el, doc);
      return button ? { type: 'button', button } : { type: 'video', video: el };
    }
  }

  if (target instanceof Element) {
    const directVideo = target.closest('video');
    if (directVideo && isCandidateVideo(directVideo)) {
      const button = findPlayerFullscreenButton(directVideo, doc);
      return button ? { type: 'button', button } : { type: 'video', video: directVideo };
    }
  }

  return null;
}

/**
 * Exits active element fullscreen or triggers video/player fullscreen under `(x, y)`.
 * Falls back to `onFallback` (browser window fullscreen) when not over a video or when blocked.
 */
export function tryToggleElementFullscreen(
  x: number,
  y: number,
  target: EventTarget | null,
  onFallback: () => void,
  doc: Document = document,
): boolean {
  const fsDoc = doc as FullscreenDocument;
  const activeFullscreenEl = fsDoc.fullscreenElement ?? fsDoc.webkitFullscreenElement ?? null;

  if (activeFullscreenEl) {
    const exit = fsDoc.exitFullscreen ?? fsDoc.webkitExitFullscreen;
    if (typeof exit !== 'function') {
      onFallback();
      return false;
    }
    try {
      const result = exit.call(fsDoc);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        void (result as Promise<void>).catch(() => onFallback());
      }
      return true;
    } catch {
      onFallback();
      return false;
    }
  }

  if (doc.fullscreenEnabled === false) {
    onFallback();
    return false;
  }

  const action = findFullscreenVideoAction(x, y, target, doc);
  if (!action) {
    onFallback();
    return false;
  }

  if (action.type === 'button') {
    try {
      action.button.click();
      return true;
    } catch {
      onFallback();
      return false;
    }
  }

  const fsEl = action.video as FullscreenElement;
  const request = fsEl.requestFullscreen ?? fsEl.webkitRequestFullscreen;
  if (typeof request !== 'function') {
    onFallback();
    return false;
  }

  try {
    const result = request.call(fsEl);
    if (result && typeof (result as Promise<void>).catch === 'function') {
      void (result as Promise<void>).catch(() => onFallback());
    }
    return true;
  } catch {
    onFallback();
    return false;
  }
}
