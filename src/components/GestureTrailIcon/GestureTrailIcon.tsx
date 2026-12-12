import type { CSSProperties } from 'react';
import {
  buildTrailGeometry,
  TRAIL_VIEWBOX_SIZE,
  type TrailGeometry,
} from '../../core/trail-geometry';
import { formatGestureArrows } from '../../shared/actions';

export { buildTrailGeometry, type TrailGeometry };

interface GestureTrailIconProps {
  sequence: string;
  color?: string;
  dotColor?: string;
  size?: number;
  animate?: boolean;
  animateEntrance?: boolean;
  className?: string;
}

export function GestureTrailIcon({
  sequence,
  color,
  dotColor,
  size = 22,
  animate = false,
  animateEntrance = true,
  className,
}: GestureTrailIconProps) {
  const geometry = buildTrailGeometry(sequence);
  if (!geometry) return null;

  const label = formatGestureArrows(sequence);
  const drawFrom = animateEntrance ? 1 : Number((1 / sequence.length).toFixed(2));
  const headFromX = Math.round((geometry.beforeEnd.x - geometry.end.x) * 100) / 100;
  const headFromY = Math.round((geometry.beforeEnd.y - geometry.end.y) * 100) / 100;
  const strokeStyle = animate
    ? ({ '--tc-draw-from': String(drawFrom) } as CSSProperties & { '--tc-draw-from': string })
    : undefined;
  const headStyle = animate
    ? ({
        '--tc-head-x': `${headFromX}px`,
        '--tc-head-y': `${headFromY}px`,
      } as CSSProperties & { '--tc-head-x': string; '--tc-head-y': string })
    : undefined;

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${TRAIL_VIEWBOX_SIZE} ${TRAIL_VIEWBOX_SIZE}`}
      width={size}
      height={size}
      fill="none"
      style={color ? { color } : undefined}
      className={className}
    >
      <title>{label}</title>
      <circle
        cx={geometry.start.x}
        cy={geometry.start.y}
        r="2.1"
        fill={dotColor ?? 'currentColor'}
        opacity={dotColor ? '1' : '0.85'}
        className={animate && animateEntrance ? 'tc-trail-dot' : undefined}
      />
      <path
        d={geometry.pathData}
        pathLength={animate ? 1 : undefined}
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={strokeStyle}
        className={animate ? 'tc-trail-stroke' : undefined}
      />
      <path
        d={geometry.arrowData}
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={headStyle}
        className={animate ? (animateEntrance ? 'tc-trail-head' : 'tc-trail-head-slide') : undefined}
      />
    </svg>
  );
}
