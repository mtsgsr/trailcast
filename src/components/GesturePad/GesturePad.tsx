import { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, RotateCcw } from 'lucide-react';
import { GestureRecognizer, resolveGestureAction } from '../../core/gesture-engine';
import {
  formatGestureArrows,
  getActionLabel,
  type GestureDirection,
} from '../../shared/actions';
import type { TrailcastSettings } from '../../shared/defaults';
import { t, type MessageKey } from '../../shared/i18n';

interface GesturePadProps {
  mode: 'record' | 'sandbox';
  settings: TrailcastSettings;
  initialSequence?: string;
  conflictActionLabel?: string | null;
  onSequenceChange?: (sequence: string) => void;
  onApply?: (sequence: string) => void;
  onCancel?: () => void;
}

const DIRECTION_BUTTONS: ReadonlyArray<{
  dir: GestureDirection;
  symbol: string;
  labelKey: MessageKey;
}> = [
  { dir: 'U', symbol: '↑', labelKey: 'padDirUpAria' },
  { dir: 'D', symbol: '↓', labelKey: 'padDirDownAria' },
  { dir: 'L', symbol: '←', labelKey: 'padDirLeftAria' },
  { dir: 'R', symbol: '→', labelKey: 'padDirRightAria' },
];

export function GesturePad({
  mode,
  settings,
  initialSequence = '',
  conflictActionLabel,
  onSequenceChange,
  onApply,
  onCancel,
}: GesturePadProps) {
  const [sequence, setSequence] = useState(initialSequence);
  const [sandboxAction, setSandboxAction] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recognizerRef = useRef<GestureRecognizer>(new GestureRecognizer(settings.sensitivity));
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    recognizerRef.current = new GestureRecognizer(settings.sensitivity);
  }, [settings.sensitivity]);

  useEffect(() => {
    setSequence(initialSequence);
  }, [initialSequence]);

  const updateSequence = useCallback(
    (next: string) => {
      setSequence(next);
      onSequenceChange?.(next);
    },
    [onSequenceChange],
  );

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  }, []);

  const syncCanvasDimensions = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.floor(rect.width * dpr));
    const targetH = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      ctx?.scale(dpr, dpr);
    }
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;

    syncCanvasDimensions();
    clearCanvas();

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    drawingRef.current = true;
    lastPointRef.current = { x, y };
    recognizerRef.current.reset();
    // Use viewport coordinates so modal/canvas layout shifts never inject phantom stroke deltas.
    recognizerRef.current.start(e.clientX, e.clientY);
    if (mode === 'record') {
      updateSequence('');
    } else {
      setSandboxAction(null);
    }
    canvas.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    if ((e.buttons & 7) === 0) {
      handlePointerUp();
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const changed = recognizerRef.current.move(e.clientX, e.clientY);
    if (changed) {
      const nextSeq = recognizerRef.current.getSequence();
      updateSequence(nextSeq);
      if (mode === 'sandbox') {
        const actionId = resolveGestureAction(nextSeq, settings, false);
        setSandboxAction(
          actionId ? getActionLabel(actionId) : t('hudUnassignedCancel'),
        );
      }
    }

    if (settings.trail.enabled && lastPointRef.current) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.strokeStyle = settings.trail.color;
        ctx.lineWidth = settings.trail.lineWidth;
        ctx.globalAlpha = settings.trail.opacity;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }

    lastPointRef.current = { x, y };
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const appendDirection = (dir: GestureDirection) => {
    if (sequence.length >= 8 || sequence.endsWith(dir)) return;
    updateSequence(`${sequence}${dir}`);
  };

  const handleClear = () => {
    clearCanvas();
    setSandboxAction(null);
    updateSequence('');
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
        {settings.trail.showHud && sequence && (
          <div
            data-testid="pad-hud"
            style={
              settings.trail.hudPosition === 'center'
                ? { borderTopColor: settings.trail.color, borderTopWidth: '3px' }
                : undefined
            }
            className={`pointer-events-none absolute left-1/2 z-10 flex -translate-x-1/2 border border-white/20 bg-zinc-950/95 text-zinc-100 shadow-lg ${
              settings.trail.hudPosition === 'top'
                ? 'top-3 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium'
                : settings.trail.hudPosition === 'bottom'
                  ? 'bottom-9 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium'
                  : settings.trail.hudPosition === 'cursor'
                    ? 'top-1/2 -translate-y-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium'
                    : 'top-1/2 min-w-[132px] -translate-y-1/2 flex-col items-center gap-1 rounded-xl px-5 py-2.5'
            }`}
          >
            <span
              className={
                settings.trail.hudPosition === 'center'
                  ? 'text-lg font-extrabold tracking-widest text-white'
                  : 'text-sm font-bold tracking-wider text-white'
              }
            >
              {formatGestureArrows(sequence)}
            </span>
            {mode === 'sandbox' && (
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: settings.trail.color }}
                />
                <span className="text-xs font-semibold text-zinc-200">
                  {sandboxAction ?? t('hudUnassignedCancel')}
                </span>
              </div>
            )}
          </div>
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onLostPointerCapture={handlePointerUp}
          onMouseDown={(e) => {
            if (e.button === 1) e.preventDefault();
          }}
          onAuxClick={(e) => {
            if (e.button === 1) e.preventDefault();
          }}
          onContextMenu={(e) => e.preventDefault()}
          aria-label={mode === 'record' ? t('padDrawAria') : t('padSandboxAria')}
          className="block h-44 w-full cursor-crosshair touch-none select-none"
        />

        <div className="pointer-events-none absolute right-3 bottom-2.5 left-3 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span data-testid="recorded-sequence" className="font-medium text-zinc-700 dark:text-zinc-200">
            {sequence ? formatGestureArrows(sequence) : t('padEmptyPrompt')}
          </span>
          <span>{t('padDragHint')}</span>
        </div>
      </div>

      {mode === 'record' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" role="group" aria-label={t('padDirectionsAria')}>
              {DIRECTION_BUTTONS.map((btn) => (
                <button
                  key={btn.dir}
                  type="button"
                  aria-label={t(btn.labelKey)}
                  onClick={() => appendDirection(btn.dir)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  {btn.symbol}
                </button>
              ))}
              <button
                type="button"
                aria-label={t('padBackspaceAria')}
                disabled={!sequence}
                onClick={() => updateSequence(sequence.slice(0, -1))}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                <Delete className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleClear}
              className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-rose-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t('padClear')}
            </button>
          </div>

          <div className="min-h-[44px]">
            {conflictActionLabel && (
              <p
                role="status"
                className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200"
              >
                {t('padConflictBefore')} <strong>{conflictActionLabel}</strong>.{' '}
                {t('padConflictAfter')}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-md border border-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {t('padCancel')}
              </button>
            )}
            {onApply && (
              <button
                type="button"
                disabled={!sequence}
                onClick={() => onApply(sequence)}
                className="rounded-md bg-rose-600 px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
              >
                {t('padSave')}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
