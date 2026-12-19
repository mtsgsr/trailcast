import type { ActionId, GestureDirection } from '../shared/actions';
import type { GestureSensitivity, TrailcastSettings } from '../shared/defaults';

const MAX_SEQUENCE_LENGTH = 8;
// Require the new axis to exceed the minor axis by 1.4x before switching directions
// so slight diagonal hand wobble does not inject unintended turns.
const AXIS_DOMINANCE_RATIO = 1.4;

const DEFAULT_SENSITIVITY: GestureSensitivity = {
  minSegmentDistance: 24,
  activationDistance: 12,
};

export class GestureRecognizer {
  private sensitivity: GestureSensitivity;
  private startX = 0;
  private startY = 0;
  private anchorX = 0;
  private anchorY = 0;
  private active = false;
  private tracking = false;
  private overflowed = false;
  private directions: GestureDirection[] = [];

  constructor(sensitivity: GestureSensitivity = DEFAULT_SENSITIVITY) {
    this.sensitivity = sensitivity;
  }

  setSensitivity(sensitivity: GestureSensitivity): void {
    this.sensitivity = sensitivity;
  }

  start(x: number, y: number): void {
    this.startX = x;
    this.startY = y;
    this.anchorX = x;
    this.anchorY = y;
    this.active = false;
    this.tracking = true;
    this.overflowed = false;
    this.directions = [];
  }

  move(x: number, y: number): boolean {
    if (!this.tracking) return false;

    if (!this.active) {
      const startDx = x - this.startX;
      const startDy = y - this.startY;
      const activationSq = this.sensitivity.activationDistance * this.sensitivity.activationDistance;
      if (startDx * startDx + startDy * startDy < activationSq) {
        return false;
      }
      this.active = true;
    }

    const dx = x - this.anchorX;
    const dy = y - this.anchorY;
    const minSegmentSq = this.sensitivity.minSegmentDistance * this.sensitivity.minSegmentDistance;

    if (dx * dx + dy * dy < minSegmentSq) {
      return false;
    }

    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const direction: GestureDirection =
      absDx >= absDy ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U';

    const lastDirection = this.directions[this.directions.length - 1];
    if (direction === lastDirection) {
      this.anchorX = x;
      this.anchorY = y;
      return false;
    }

    const major = Math.max(absDx, absDy);
    const minor = Math.min(absDx, absDy);
    if (lastDirection !== undefined && major < minor * AXIS_DOMINANCE_RATIO) {
      return false;
    }

    this.anchorX = x;
    this.anchorY = y;

    if (this.directions.length < MAX_SEQUENCE_LENGTH) {
      this.directions.push(direction);
      return true;
    }

    if (!this.overflowed) {
      this.overflowed = true;
      return true;
    }

    return false;
  }

  isActivated(): boolean {
    return this.active;
  }

  isOverflowed(): boolean {
    return this.overflowed;
  }

  getSequence(): string {
    return this.overflowed ? '' : this.directions.join('');
  }

  reset(): void {
    this.startX = 0;
    this.startY = 0;
    this.anchorX = 0;
    this.anchorY = 0;
    this.active = false;
    this.tracking = false;
    this.overflowed = false;
    this.directions = [];
  }
}

export function resolveGestureAction(
  sequence: string,
  settings: Pick<TrailcastSettings, 'bindings' | 'linkBindings'>,
  isOverLink: boolean,
): ActionId | null {
  if (!sequence) return null;

  if (isOverLink) {
    const linkAction = settings.linkBindings[sequence];
    if (linkAction) return linkAction;
  }

  return settings.bindings[sequence] ?? null;
}

export function hasBoundGesturePrefix(
  sequence: string,
  settings: Pick<TrailcastSettings, 'bindings' | 'linkBindings'>,
  isOverLink: boolean,
): boolean {
  if (!sequence) return false;

  if (Object.keys(settings.bindings).some((boundSeq) => boundSeq.startsWith(sequence))) {
    return true;
  }

  if (
    isOverLink &&
    Object.keys(settings.linkBindings).some((boundSeq) => boundSeq.startsWith(sequence))
  ) {
    return true;
  }

  return false;
}
