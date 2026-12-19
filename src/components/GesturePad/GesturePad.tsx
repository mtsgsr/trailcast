import { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, RotateCcw } from 'lucide-react';
import {
  GestureRecognizer,
  hasBoundGesturePrefix,
  resolveGestureAction,
} from '../../core/gesture-engine';
import {
  formatGestureArrows,
  getActionLabel,
  type GestureDirection,
} from '../../shared/actions';
import type { TrailcastSettings } from '../../shared/defaults';
import { t, type MessageKey } from '../../shared/i18n';
import { GestureTrailIcon } from '../GestureTrailIcon/GestureTrailIcon';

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
  const [sandboxMatch, setSandboxMatch] = useState<{ label: string; matched: boolean } | null>(
    null,
  );
  const [invalidReason, setInvalidReason] = useState<'no-match' | 'overflow' | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRectRef = useRef<DOMRect | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const recognizerRef = useRef<GestureRecognizer | null>(null);
  const sandboxDeadEndRef = useRef(false);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const getRecognizer = useCallback(() => {
    recognizerRef.current ??= new GestureRecognizer(settings.sensitivity);
    return recognizerRef.current;
  }, [settings.sensitivity]);

  useEffect(() => {
    recognizerRef.current?.setSensitivity(settings.sensitivity);
  }, [settings.sensitivity]);

  useEffect(() => {
    setSequence(initialSequence);
    setInvalidReason(null);
    sandboxDeadEndRef.current = false;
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

    let drawCtx: CanvasRenderingContext2D | null = null;
    if (settings.trail.enabled) {
      drawCtx = canvas.getContext('2d');
      if (drawCtx) {
        drawCtx.strokeStyle = settings.trail.color;
        drawCtx.lineWidth = settings.trail.lineWidth;
        drawCtx.globalAlpha = settings.trail.opacity;
        drawCtx.lineCap = 'round';
        drawCtx.lineJoin = 'round';
      }
    }

    drawingRef.current = true;
    canvasRectRef.current = rect;
    ctxRef.current = drawCtx;
    lastPointRef.current = { x, y };
    sandboxDeadEndRef.current = false;
    setInvalidReason(null);
    const recognizer = getRecognizer();
    recognizer.reset();
    // Use viewport coordinates so modal/canvas layout shifts never inject phantom stroke deltas.
    recognizer.start(e.clientX, e.clientY);
    if (mode === 'record') {
      updateSequence('');
    } else {
      setSandboxMatch(null);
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

    const rect = canvasRectRef.current ?? canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const recognizer = getRecognizer();
    const changed = recognizer.move(e.clientX, e.clientY);
    if (changed) {
      if (mode === 'sandbox' && sandboxDeadEndRef.current) {
        // Stay in the dead-end × cancel state for the remainder of this stroke.
      } else if (recognizer.isOverflowed()) {
        if (mode === 'sandbox') {
          sandboxDeadEndRef.current = true;
          setSandboxMatch(null);
        }
        setInvalidReason('overflow');
        updateSequence('');
      } else {
        const nextSeq = recognizer.getSequence();
        if (mode === 'record') {
          updateSequence(nextSeq);
        } else {
          const actionId = resolveGestureAction(nextSeq, settings, false);
          if (actionId) {
            updateSequence(nextSeq);
            setSandboxMatch({ label: getActionLabel(actionId), matched: true });
          } else if (hasBoundGesturePrefix(nextSeq, settings, false)) {
            updateSequence(nextSeq);
            setSandboxMatch({ label: t('hudUnassignedCancel'), matched: false });
          } else {
            sandboxDeadEndRef.current = true;
            setInvalidReason('no-match');
            updateSequence('');
            setSandboxMatch(null);
          }
        }
      }
    }

    if (settings.trail.enabled && lastPointRef.current) {
      const ctx = ctxRef.current ?? canvas.getContext('2d');
      if (ctx) {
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
    canvasRectRef.current = null;
    ctxRef.current = null;
    lastPointRef.current = null;
  };

  const appendDirection = (dir: GestureDirection) => {
    if (sequence.length >= 8 || sequence.endsWith(dir)) return;
    setInvalidReason(null);
    updateSequence(`${sequence}${dir}`);
  };

  const handleClear = () => {
    clearCanvas();
    sandboxDeadEndRef.current = false;
    setInvalidReason(null);
    setSandboxMatch(null);
    updateSequence('');
  };

  const renderPreviewContent = () => {
    const isInvalid = invalidReason !== null;
    const sandboxInvalidLabel =
      invalidReason === 'no-match' ? t('hudNoMatchCancel') : t('hudInvalidGesture');

    if (mode === 'sandbox') {
      if (!settings.trail.showHud || (!sequence && !isInvalid)) {
        const text = isInvalid
          ? sandboxInvalidLabel
          : sequence
            ? (sandboxMatch?.label ?? t('hudUnassignedCancel'))
            : t('padEmptyPrompt');
        return (
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{text}</span>
        );
      }

      const isMuted = isInvalid || sandboxMatch?.matched === false;

      return (
        <div
          data-testid="pad-hud"
          className="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-zinc-950 px-3.5 py-1.5 text-xs font-medium text-zinc-100 shadow-xs"
        >
          {isInvalid ? (
            <span className="text-sm font-bold text-zinc-100" aria-hidden="true">
              ×
            </span>
          ) : (
            <GestureTrailIcon
              key={sequence}
              sequence={sequence}
              color="#ffffff"
              dotColor={settings.trail.color}
              size={22}
              animate
              animateEntrance={sequence.length <= 1}
            />
          )}
          <span className="h-3.5 w-px bg-white/20" aria-hidden="true" />
          <span className="flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${isMuted ? 'opacity-45' : ''}`}
              style={{ backgroundColor: settings.trail.color }}
            />
            <span
              className={`text-xs font-semibold ${isMuted ? 'text-zinc-400' : 'text-zinc-100'}`}
            >
              {isInvalid
                ? sandboxInvalidLabel
                : (sandboxMatch?.label ?? t('hudUnassignedCancel'))}
            </span>
          </span>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-2">
        {settings.trail.showHud && (sequence || isInvalid) && (
          <div
            data-testid="pad-hud"
            className="inline-flex items-center justify-center rounded-full border border-white/15 bg-zinc-950 px-2.5 py-1 shadow-xs"
          >
            {isInvalid ? (
              <span className="text-xs font-bold text-zinc-100" aria-hidden="true">
                ×
              </span>
            ) : (
              <GestureTrailIcon
                key={sequence}
                sequence={sequence}
                color="#ffffff"
                dotColor={settings.trail.color}
                size={20}
                animate
                animateEntrance={sequence.length <= 1}
              />
            )}
          </div>
        )}
        <span
          data-testid="recorded-sequence"
          className={`text-xs font-medium ${
            isInvalid
              ? 'text-zinc-500 dark:text-zinc-400'
              : 'text-zinc-700 dark:text-zinc-200'
          }`}
        >
          {isInvalid
            ? t('padInvalidGesture')
            : sequence
              ? formatGestureArrows(sequence)
              : t('padEmptyPrompt')}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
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
          className={`block w-full cursor-crosshair touch-none select-none ${
            mode === 'sandbox' ? 'h-52' : 'h-44'
          }`}
        />
      </div>

      <div
        data-testid="pad-preview-bar"
        className="flex min-h-[52px] flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/70"
      >
        {renderPreviewContent()}

        <span className="text-xs text-zinc-500 dark:text-zinc-400">{t('padDragHint')}</span>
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
                onClick={() => {
                  setInvalidReason(null);
                  updateSequence(sequence.slice(0, -1));
                }}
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
