import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildTrailGeometry, GestureTrailIcon } from './GestureTrailIcon';

describe('buildTrailGeometry', () => {
  it('returns null for empty or invalid sequences', () => {
    expect(buildTrailGeometry('')).toBeNull();
    expect(buildTrailGeometry('X')).toBeNull();
  });

  it('builds a straight centered path for single-direction gestures', () => {
    const geom = buildTrailGeometry('L');
    expect(geom).not.toBeNull();
    expect(geom!.start.x).toBeGreaterThan(geom!.end.x);
    expect(geom!.start.y).toBe(14);
    expect(geom!.end.y).toBe(14);
    expect(geom!.pathData).toContain('M ');
    expect(geom!.arrowData).toContain('L ');
  });

  it('offsets return legs into a hairpin U-turn for 180-degree reversals', () => {
    const ud = buildTrailGeometry('UD');
    expect(ud).not.toBeNull();
    expect(ud!.start.x).not.toBe(ud!.end.x);
    expect(ud!.pathData).toContain(' Q ');

    const rl = buildTrailGeometry('RL');
    expect(rl).not.toBeNull();
    expect(rl!.start.y).not.toBe(rl!.end.y);
    expect(rl!.pathData).toContain(' Q ');
  });

  it('normalizes multi-segment strokes inside the 28x28 viewBox', () => {
    for (const seq of ['DR', 'RU', 'DRUL']) {
      const geom = buildTrailGeometry(seq);
      expect(geom).not.toBeNull();
      expect(geom!.start.x).toBeGreaterThanOrEqual(4);
      expect(geom!.start.x).toBeLessThanOrEqual(24);
      expect(geom!.end.y).toBeGreaterThanOrEqual(4);
      expect(geom!.end.y).toBeLessThanOrEqual(24);
    }
  });
});

describe('GestureTrailIcon', () => {
  it('renders a trail-only SVG tinted with the active trail color and accessible arrow label', () => {
    const { container } = render(<GestureTrailIcon sequence="DR" color="#E11D48" />);

    const svg = screen.getByRole('img', { name: '↓ →' });
    expect(svg).toHaveStyle({ color: '#E11D48' });
    expect(container.querySelectorAll('circle')).toHaveLength(1);
    expect(container.querySelectorAll('path')).toHaveLength(2);
  });

  it('renders nothing for an empty sequence', () => {
    const { container } = render(<GestureTrailIcon sequence="" />);
    expect(container.firstChild).toBeNull();
  });

  it('adds draw-in animation classes only when animate is enabled', () => {
    const { container: staticContainer } = render(<GestureTrailIcon sequence="DR" />);
    expect(staticContainer.querySelector('.tc-trail-stroke')).toBeNull();

    const { container: animatedContainer } = render(<GestureTrailIcon sequence="DR" animate />);
    expect(animatedContainer.querySelector('circle.tc-trail-dot')).not.toBeNull();
    const animatedStroke = animatedContainer.querySelector('path.tc-trail-stroke');
    expect(animatedStroke).not.toBeNull();
    expect(animatedStroke?.getAttribute('pathLength')).toBe('1');
    expect(animatedContainer.querySelector('path.tc-trail-head')).not.toBeNull();

    const { container: extendedContainer } = render(
      <GestureTrailIcon sequence="DR" animate animateEntrance={false} />,
    );
    expect(extendedContainer.querySelector('circle.tc-trail-dot')).toBeNull();
    expect(extendedContainer.querySelector('path.tc-trail-head')).toBeNull();
    const extendedStroke = extendedContainer.querySelector('path.tc-trail-stroke') as SVGPathElement | null;
    expect(extendedStroke).not.toBeNull();
    expect(extendedStroke?.getAttribute('pathLength')).toBe('1');
    expect(extendedStroke?.style.getPropertyValue('--tc-draw-from')).toBe('0.5');
    const extendedHead = extendedContainer.querySelector('path.tc-trail-head-slide') as SVGPathElement | null;
    expect(extendedHead).not.toBeNull();
    expect(extendedHead?.style.getPropertyValue('--tc-head-x')).toBe('-17px');
    expect(extendedHead?.style.getPropertyValue('--tc-head-y')).toBe('0px');
  });
});
