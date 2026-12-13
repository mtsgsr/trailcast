import type { GestureDirection } from '../shared/actions';

interface Point {
  x: number;
  y: number;
}

export interface TrailGeometry {
  start: Point;
  beforeEnd: Point;
  end: Point;
  pathData: string;
  arrowData: string;
}

export const TRAIL_VIEWBOX_SIZE = 28;
const VIEWBOX_PADDING = 5.5;
const HAIRPIN_OFFSET = 0.42;
const MAX_GEOMETRY_CACHE_SIZE = 128;
const TRAIL_GEOMETRY_CACHE = new Map<string, TrailGeometry>();

const DIRECTION_VECTORS: Record<GestureDirection, Point> = {
  U: { x: 0, y: -1 },
  D: { x: 0, y: 1 },
  L: { x: -1, y: 0 },
  R: { x: 1, y: 0 },
};

const ARROW_TO_DIRECTION: Record<string, GestureDirection> = {
  '↑': 'U',
  '↓': 'D',
  '←': 'L',
  '→': 'R',
};

function roundCoord(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Normalizes a sequence of UDLR letters or directional arrows (e.g. "↓ →" -> "DR").
 * Returns null for non-gesture text badges such as "Paused" or "×".
 */
export function parseGestureSequence(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let normalized = '';
  for (const char of trimmed) {
    if (char === ' ') continue;
    if (char in DIRECTION_VECTORS) {
      normalized += char;
      continue;
    }
    const mapped = ARROW_TO_DIRECTION[char];
    if (mapped) {
      normalized += mapped;
      continue;
    }
    return null;
  }

  return normalized || null;
}

export function computeTrailAnimationMetrics(
  sequence: string,
  geometry: TrailGeometry,
  animateEntrance: boolean,
): { drawFrom: number; headFromX: number; headFromY: number } {
  return {
    drawFrom: animateEntrance ? 1 : Number((1 / sequence.length).toFixed(2)),
    headFromX: roundCoord(geometry.beforeEnd.x - geometry.end.x),
    headFromY: roundCoord(geometry.beforeEnd.y - geometry.end.y),
  };
}

/**
 * Converts a gesture sequence (e.g. "DR", "UD") into centered 28x28 SVG path data
 * with rounded corners and slight hairpin U-turns on 180-degree reversals.
 */
export function buildTrailGeometry(sequence: string): TrailGeometry | null {
  if (!sequence) return null;

  const cached = TRAIL_GEOMETRY_CACHE.get(sequence);
  if (cached) return cached;

  const rawPoints: Point[] = [{ x: 0, y: 0 }];
  let current: Point = { x: 0, y: 0 };
  let prevVec: Point | null = null;

  for (const char of sequence) {
    const vec = DIRECTION_VECTORS[char as GestureDirection];
    if (!vec) return null;

    if (prevVec && prevVec.x + vec.x === 0 && prevVec.y + vec.y === 0) {
      // Shift perpendicularly before reversing so back-and-forth strokes don't overlap.
      const perp: Point = vec.x === 0 ? { x: HAIRPIN_OFFSET, y: 0 } : { x: 0, y: HAIRPIN_OFFSET };
      current = { x: current.x + perp.x, y: current.y + perp.y };
      rawPoints.push(current);
    }

    current = { x: current.x + vec.x, y: current.y + vec.y };
    rawPoints.push(current);
    prevVec = vec;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of rawPoints) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const usable = TRAIL_VIEWBOX_SIZE - VIEWBOX_PADDING * 2;
  const scale = usable / Math.max(spanX, spanY, 1);
  const offsetX = (TRAIL_VIEWBOX_SIZE - spanX * scale) / 2 - minX * scale;
  const offsetY = (TRAIL_VIEWBOX_SIZE - spanY * scale) / 2 - minY * scale;

  const points: Point[] = rawPoints.map((pt) => ({
    x: roundCoord(pt.x * scale + offsetX),
    y: roundCoord(pt.y * scale + offsetY),
  }));

  const start = points[0];
  const beforeEnd = points[points.length - 2];
  const end = points[points.length - 1];
  if (!start || !beforeEnd || !end) return null;

  let pathData = `M ${start.x} ${start.y}`;
  for (let i = 1; i < points.length; i++) {
    const curr = points[i]!;
    if (i < points.length - 1) {
      const prev = points[i - 1]!;
      const next = points[i + 1]!;
      const v1x = curr.x - prev.x;
      const v1y = curr.y - prev.y;
      const v2x = next.x - curr.x;
      const v2y = next.y - curr.y;
      const len1 = Math.hypot(v1x, v1y);
      const len2 = Math.hypot(v2x, v2y);

      if (len1 > 0 && len2 > 0) {
        const radius = Math.min(3.8, len1 * 0.45, len2 * 0.45);
        const inX = roundCoord(curr.x - (v1x / len1) * radius);
        const inY = roundCoord(curr.y - (v1y / len1) * radius);
        const outX = roundCoord(curr.x + (v2x / len2) * radius);
        const outY = roundCoord(curr.y + (v2y / len2) * radius);
        pathData += ` L ${inX} ${inY} Q ${curr.x} ${curr.y} ${outX} ${outY}`;
        continue;
      }
    }
    pathData += ` L ${curr.x} ${curr.y}`;
  }

  const angle = Math.atan2(end.y - beforeEnd.y, end.x - beforeEnd.x);
  const headLen = 4.2;
  const spread = 0.65;
  const ax1 = roundCoord(end.x - headLen * Math.cos(angle - spread));
  const ay1 = roundCoord(end.y - headLen * Math.sin(angle - spread));
  const ax2 = roundCoord(end.x - headLen * Math.cos(angle + spread));
  const ay2 = roundCoord(end.y - headLen * Math.sin(angle + spread));
  const arrowData = `M ${ax1} ${ay1} L ${end.x} ${end.y} L ${ax2} ${ay2}`;

  const result: TrailGeometry = { start, beforeEnd, end, pathData, arrowData };
  if (TRAIL_GEOMETRY_CACHE.size >= MAX_GEOMETRY_CACHE_SIZE) {
    TRAIL_GEOMETRY_CACHE.clear();
  }
  TRAIL_GEOMETRY_CACHE.set(sequence, result);
  return result;
}
