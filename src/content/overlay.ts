import type { TrailAppearance } from '../shared/defaults';
import { t } from '../shared/i18n';

interface Point {
  x: number;
  y: number;
}

const OVERLAY_ATTR = 'data-trailcast-overlay';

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
`;

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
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
    mountTarget
      .querySelectorAll(`[${OVERLAY_ATTR}="true"]`)
      .forEach((staleNode) => staleNode.remove());

    this.appearance = appearance;

    const host = document.createElement('div');
    host.setAttribute(OVERLAY_ATTR, 'true');
    host.style.cssText =
      'position:fixed;inset:0;pointer-events:none;z-index:2147483647;margin:0;padding:0;';

    // Closed Shadow DOM isolates Trailcast's canvas and HUD from host page stylesheets.
    const shadow = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = OVERLAY_CSS;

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

    shadow.append(style, root);
    mountTarget.appendChild(host);

    this.host = host;
    this.root = root;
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

  updateHud(arrows: string, actionLabel: string | null): void {
    if (!this.hud || !this.arrowsEl || !this.labelEl || !this.dotEl) return;

    if (!arrows) {
      this.hud.classList.remove('tc-visible');
      return;
    }

    this.arrowsEl.textContent = arrows;
    if (actionLabel) {
      this.labelEl.textContent = actionLabel;
      this.labelEl.classList.remove('tc-unassigned');
      this.dotEl.style.opacity = '1';
    } else {
      this.labelEl.textContent = t('hudUnassignedCancel');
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
    if (this.holdTimerId !== null) {
      window.clearTimeout(this.holdTimerId);
      this.holdTimerId = null;
    }

    if (!this.host || !this.root) {
      this.destroy();
      return;
    }

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.flushPoints();

    if (this.fadeTimerId !== null) {
      window.clearTimeout(this.fadeTimerId);
    }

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
    if (this.holdTimerId !== null) {
      window.clearTimeout(this.holdTimerId);
      this.holdTimerId = null;
    }

    if (this.fadeTimerId !== null) {
      window.clearTimeout(this.fadeTimerId);
      this.fadeTimerId = null;
    }

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.pendingPoints = [];
    this.lastDrawnPoint = null;
    this.appearance = null;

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
      this.host.remove();
      this.host = null;
    }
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
}
