import {
  buildTrailGeometry,
  computeTrailAnimationMetrics,
  parseGestureSequence,
  TRAIL_VIEWBOX_SIZE,
} from '../core/trail-geometry';
import type { TrailAppearance } from '../shared/defaults';
import { t } from '../shared/i18n';

interface Point {
  x: number;
  y: number;
}

const OVERLAY_ATTR = 'data-trailcast-overlay';
const NON_CONTAINER_TAGS = new Set([
  'VIDEO',
  'IMG',
  'IFRAME',
  'CANVAS',
  'SVG',
  'EMBED',
  'OBJECT',
]);

type PopoverHostElement = HTMLDivElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

function getFullscreenElement(): Element | null {
  return (
    document.fullscreenElement ??
    (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ??
    null
  );
}

function canHostChildOverlay(element: Element): boolean {
  return !NON_CONTAINER_TAGS.has(element.tagName);
}

const OVERLAY_CSS = `
  :host {
    all: initial;
  }
  .tc-root {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 2147483647;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .tc-canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .tc-hud {
    position: fixed;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 9px 16px;
    border-radius: 9999px;
    background: rgba(15, 15, 18, 0.94);
    color: #fafafa;
    border: 1px solid rgba(255, 255, 255, 0.2);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.38);
    backdrop-filter: blur(10px);
    font-size: 14px;
    line-height: 1.2;
    white-space: nowrap;
    opacity: 0;
    transition: opacity 90ms ease-out, transform 90ms ease-out;
  }
  .tc-hud.tc-visible {
    opacity: 1;
  }
  .tc-hud.tc-hud-center {
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 16px 26px;
    min-width: 170px;
    border-radius: 14px;
    border: 1.5px solid rgba(255, 255, 255, 0.22);
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.48);
    transform: translate(-50%, -50%) scale(0.94);
  }
  .tc-hud.tc-hud-center.tc-visible {
    transform: translate(-50%, -50%) scale(1);
  }
  .tc-arrows {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: #ffffff;
  }
  .tc-hud-center .tc-arrows {
    font-size: 28px;
    font-weight: 800;
    letter-spacing: 0.14em;
    line-height: 1.1;
  }
  .tc-divider {
    width: 1px;
    height: 14px;
    background: rgba(255, 255, 255, 0.22);
  }
  .tc-hud-center .tc-divider {
    display: none;
  }
  .tc-label-row {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .tc-dot {
    width: 8px;
    height: 8px;
    border-radius: 9999px;
    flex-shrink: 0;
  }
  .tc-label {
    font-weight: 600;
    color: #f4f4f5;
  }
  .tc-label.tc-unassigned {
    color: #a1a1aa;
  }
  @keyframes tc-trail-dot {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes tc-trail-draw {
    from { stroke-dashoffset: var(--tc-draw-from, 1); }
    to { stroke-dashoffset: 0; }
  }
  @keyframes tc-trail-head-enter {
    0% { opacity: 0; transform: translate(var(--tc-head-x, 0px), var(--tc-head-y, 0px)); }
    25% { opacity: 1; }
    100% { opacity: 1; transform: translate(0px, 0px); }
  }
  @keyframes tc-trail-head-slide {
    from { transform: translate(var(--tc-head-x, 0px), var(--tc-head-y, 0px)); }
    to { transform: translate(0px, 0px); }
  }
  .tc-trail-dot {
    animation: tc-trail-dot 120ms ease-out both;
  }
  .tc-trail-stroke {
    stroke-dasharray: 1;
    animation: tc-trail-draw 240ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .tc-trail-head {
    animation: tc-trail-head-enter 240ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .tc-trail-head-slide {
    animation: tc-trail-head-slide 240ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  @media (prefers-reduced-motion: reduce) {
    .tc-trail-dot,
    .tc-trail-stroke,
    .tc-trail-head,
    .tc-trail-head-slide {
      animation: none;
    }
  }
`;

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const SVG_NS = 'http://www.w3.org/2000/svg';
let cachedOverlaySheet: CSSStyleSheet | null | undefined;

function getOverlayStyleSheet(): CSSStyleSheet | null {
  if (cachedOverlaySheet !== undefined) return cachedOverlaySheet;
  try {
    if (
      typeof CSSStyleSheet !== 'undefined' &&
      typeof CSSStyleSheet.prototype.replaceSync === 'function'
    ) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(OVERLAY_CSS);
      cachedOverlaySheet = sheet;
      return sheet;
    }
  } catch {
    // Fall back to inline <style> when constructable stylesheets are unavailable
  }
  cachedOverlaySheet = null;
  return null;
}

/**
 * Builds an inline SVG mini-trail element for the live HUD when `badge` represents
 * a gesture sequence; returns null for plain status badges ("Paused", "Pinned", "×").
 */
export function createHudTrailSvg(
  badge: string,
  dotColor: string,
  size: number,
  animateEntrance = true,
): SVGSVGElement | null {
  const sequence = parseGestureSequence(badge);
  if (!sequence) return null;

  const geometry = buildTrailGeometry(sequence);
  if (!geometry) return null;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${TRAIL_VIEWBOX_SIZE} ${TRAIL_VIEWBOX_SIZE}`);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const dot = document.createElementNS(SVG_NS, 'circle');
  dot.setAttribute('cx', String(geometry.start.x));
  dot.setAttribute('cy', String(geometry.start.y));
  dot.setAttribute('r', '2.1');
  dot.setAttribute('fill', dotColor);
  if (animateEntrance) {
    dot.setAttribute('class', 'tc-trail-dot');
  }

  const { drawFrom, headFromX, headFromY } = computeTrailAnimationMetrics(
    sequence,
    geometry,
    animateEntrance,
  );

  const createStrokePath = (
    d: string,
    className: string | null,
    withPathLength = false,
  ): SVGPathElement => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke', '#ffffff');
    path.setAttribute('stroke-width', '2.2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    if (withPathLength) {
      path.setAttribute('pathLength', '1');
      path.style.setProperty('--tc-draw-from', String(drawFrom));
    } else {
      path.style.setProperty('--tc-head-x', `${headFromX}px`);
      path.style.setProperty('--tc-head-y', `${headFromY}px`);
    }
    if (className) {
      path.setAttribute('class', className);
    }
    return path;
  };

  svg.append(
    dot,
    createStrokePath(geometry.pathData, 'tc-trail-stroke', true),
    createStrokePath(geometry.arrowData, animateEntrance ? 'tc-trail-head' : 'tc-trail-head-slide'),
  );
  return svg;
}

export class GestureOverlay {
  private host: HTMLDivElement | null = null;
  private root: HTMLDivElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private hud: HTMLDivElement | null = null;
  private dotEl: HTMLSpanElement | null = null;
  private arrowsEl: HTMLSpanElement | null = null;
  private labelEl: HTMLSpanElement | null = null;

  private appearance: TrailAppearance | null = null;
  private hudVisible = false;
  private lastDrawnPoint: Point | null = null;
  private pendingPoints: Point[] = [];
  private rafId: number | null = null;
  private fadeTimerId: number | null = null;
  private holdTimerId: number | null = null;

  start(x: number, y: number, appearance: TrailAppearance): void {
    this.destroy();

    const mountTarget = document.documentElement;
    if (!mountTarget) return;

    // Remove any orphaned overlay left by a previous extension instance across worlds.
    document
      .querySelectorAll(`[${OVERLAY_ATTR}="true"]`)
      .forEach((staleNode) => staleNode.remove());

    this.appearance = appearance;

    const host = document.createElement('div') as PopoverHostElement;
    host.setAttribute(OVERLAY_ATTR, 'true');
    // Explicitly clear User-Agent `[popover]` defaults (centered auto-margin, inset, border, backdrop).
    host.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;pointer-events:none;z-index:2147483647;margin:0;padding:0;border:0;background:transparent;overflow:visible;';

    // Closed Shadow DOM isolates Trailcast's canvas and HUD from host page stylesheets.
    const shadow = host.attachShadow({ mode: 'closed' });

    const root = document.createElement('div');
    root.className = 'tc-root';

    if (appearance.enabled) {
      const canvas = document.createElement('canvas');
      canvas.className = 'tc-canvas';

      // Scale backing store by devicePixelRatio so trails stay crisp on HiDPI/Retina screens.
      const dpr = window.devicePixelRatio || 1;
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.strokeStyle = appearance.color;
        ctx.lineWidth = appearance.lineWidth;
        ctx.globalAlpha = appearance.opacity;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        this.ctx = ctx;
      }

      this.canvas = canvas;
      root.appendChild(canvas);
    }

    if (appearance.showHud) {
      const hud = document.createElement('div');
      hud.className = 'tc-hud';
      this.applyHudPosition(hud, x, y, appearance);

      const arrows = document.createElement('span');
      arrows.className = 'tc-arrows';

      const divider = document.createElement('span');
      divider.className = 'tc-divider';

      const labelRow = document.createElement('span');
      labelRow.className = 'tc-label-row';

      const dot = document.createElement('span');
      dot.className = 'tc-dot';
      dot.style.backgroundColor = appearance.color;

      const label = document.createElement('span');
      label.className = 'tc-label';

      labelRow.append(dot, label);
      hud.append(arrows, divider, labelRow);
      root.appendChild(hud);

      this.hud = hud;
      this.dotEl = dot;
      this.arrowsEl = arrows;
      this.labelEl = label;
    }

    const sheet = getOverlayStyleSheet();
    if (sheet && 'adoptedStyleSheets' in shadow) {
      shadow.adoptedStyleSheets = [sheet];
      shadow.append(root);
    } else {
      const style = document.createElement('style');
      style.textContent = OVERLAY_CSS;
      shadow.append(style, root);
    }
    this.mountHost(host, mountTarget);

    this.host = host;
    this.root = root;
    this.hudVisible = false;
    this.lastDrawnPoint = { x, y };
    this.pendingPoints = [];
  }

  addPoint(x: number, y: number): void {
    if (!this.ctx || !this.appearance?.enabled) return;
    this.pendingPoints.push({ x, y });
    if (this.rafId === null) {
      this.rafId = window.requestAnimationFrame(() => this.flushPoints());
    }
  }

  updateHud(arrows: string, actionLabel: string | null, muted = false): void {
    if (!this.hud || !this.arrowsEl || !this.labelEl || !this.dotEl) return;

    if (!arrows) {
      this.hudVisible = false;
      this.hud.classList.remove('tc-visible');
      return;
    }

    const size = this.appearance?.hudPosition === 'center' ? 36 : 22;
    const trailSvg = createHudTrailSvg(
      arrows,
      this.appearance?.color ?? '#E11D48',
      size,
      !this.hudVisible,
    );
    this.hudVisible = true;
    if (trailSvg) {
      this.arrowsEl.replaceChildren(trailSvg);
    } else {
      this.arrowsEl.textContent = arrows;
    }
    if (actionLabel && !muted) {
      this.labelEl.textContent = actionLabel;
      this.labelEl.classList.remove('tc-unassigned');
      this.dotEl.style.opacity = '1';
    } else {
      this.labelEl.textContent = actionLabel ?? t('hudUnassignedCancel');
      this.labelEl.classList.add('tc-unassigned');
      this.dotEl.style.opacity = '0.45';
    }
    this.hud.classList.add('tc-visible');
  }

  /**
   * Briefly shows a HUD-only confirmation pill (no trail canvas allocation)
   * for silent background actions or pause/resume notices, then fades out.
   */
  flashHud(
    arrows: string,
    actionLabel: string,
    appearance: TrailAppearance,
    x?: number,
    y?: number,
    holdMs = 380,
  ): void {
    if (!appearance.showHud) {
      this.destroy();
      return;
    }

    const hudPosition =
      appearance.hudPosition === 'cursor' && (x === undefined || y === undefined)
        ? 'top'
        : appearance.hudPosition;

    this.start(x ?? 0, y ?? 0, {
      ...appearance,
      enabled: false,
      hudPosition,
    });
    this.updateHud(arrows, actionLabel);
    this.holdTimerId = window.setTimeout(() => {
      this.holdTimerId = null;
      this.fadeOut(180);
    }, holdMs);
  }

  fadeOut(durationMs = 120): void {
    this.clearHoldTimer();

    if (!this.host || !this.root) {
      this.destroy();
      return;
    }

    this.cancelPendingFrame();
    this.flushPoints();
    this.clearFadeTimer();

    this.root.style.transition = `opacity ${durationMs}ms ease-out`;
    // Force layout flush before setting opacity to 0 so the fade transition triggers reliably.
    void this.root.offsetWidth;
    this.root.style.opacity = '0';

    this.fadeTimerId = window.setTimeout(() => {
      this.fadeTimerId = null;
      this.destroy();
    }, durationMs);
  }

  destroy(): void {
    this.clearHoldTimer();
    this.clearFadeTimer();
    this.cancelPendingFrame();

    this.pendingPoints = [];
    this.lastDrawnPoint = null;
    this.appearance = null;
    this.hudVisible = false;

    if (this.canvas) {
      // Zeroing canvas dimensions releases the GPU backing buffer immediately when idle.
      this.canvas.width = 0;
      this.canvas.height = 0;
      this.canvas = null;
    }

    this.ctx = null;
    this.hud = null;
    this.dotEl = null;
    this.arrowsEl = null;
    this.labelEl = null;
    this.root = null;

    if (this.host) {
      const popoverHost = this.host as PopoverHostElement;
      if (popoverHost.hasAttribute('popover') && typeof popoverHost.hidePopover === 'function') {
        try {
          popoverHost.hidePopover();
        } catch {
          // Ignore if popover was already hidden or detached
        }
      }
      this.host.remove();
      this.host = null;
    }
  }

  private mountHost(host: PopoverHostElement, mountTarget: HTMLElement): void {
    const fullscreenEl = getFullscreenElement();
    if (fullscreenEl) {
      if (typeof host.showPopover === 'function') {
        try {
          // Promoting to the Top Layer keeps trails visible above fullscreen <video> and <iframe> elements.
          host.setAttribute('popover', 'manual');
          mountTarget.appendChild(host);
          host.showPopover();
          return;
        } catch {
          host.removeAttribute('popover');
          host.remove();
        }
      }

      if (canHostChildOverlay(fullscreenEl)) {
        fullscreenEl.appendChild(host);
        return;
      }
    }

    mountTarget.appendChild(host);
  }

  private applyHudPosition(
    hud: HTMLDivElement,
    x: number,
    y: number,
    appearance: TrailAppearance,
  ): void {
    if (appearance.hudPosition === 'top') {
      hud.style.top = '24px';
      hud.style.left = '50%';
      hud.style.transform = 'translateX(-50%)';
      return;
    }

    if (appearance.hudPosition === 'bottom') {
      hud.style.bottom = '24px';
      hud.style.left = '50%';
      hud.style.transform = 'translateX(-50%)';
      return;
    }

    if (appearance.hudPosition === 'cursor') {
      const clampedX = clampNumber(x, 110, Math.max(110, window.innerWidth - 110));
      const clampedY = clampNumber(y - 44, 24, Math.max(24, window.innerHeight - 64));
      hud.style.top = `${clampedY}px`;
      hud.style.left = `${clampedX}px`;
      hud.style.transform = 'translateX(-50%)';
      return;
    }

    hud.classList.add('tc-hud-center');
    hud.style.top = '50%';
    hud.style.left = '50%';
    hud.style.borderTop = `3px solid ${appearance.color}`;
  }

  private flushPoints(): void {
    this.rafId = null;
    if (!this.ctx || !this.lastDrawnPoint || this.pendingPoints.length === 0) {
      return;
    }

    this.ctx.beginPath();
    this.ctx.moveTo(this.lastDrawnPoint.x, this.lastDrawnPoint.y);

    for (const point of this.pendingPoints) {
      this.ctx.lineTo(point.x, point.y);
      this.lastDrawnPoint = point;
    }

    this.ctx.stroke();
    this.pendingPoints = [];
  }

  private clearHoldTimer(): void {
    if (this.holdTimerId !== null) {
      window.clearTimeout(this.holdTimerId);
      this.holdTimerId = null;
    }
  }

  private clearFadeTimer(): void {
    if (this.fadeTimerId !== null) {
      window.clearTimeout(this.fadeTimerId);
      this.fadeTimerId = null;
    }
  }

  private cancelPendingFrame(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
