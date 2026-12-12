import '@testing-library/jest-dom/vitest';

// jsdom does not implement 2D canvas rendering; return a lightweight no-op context for UI tests.
HTMLCanvasElement.prototype.getContext = (() => ({
  clearRect: () => {},
  beginPath: () => {},
  moveTo: () => {},
  lineTo: () => {},
  stroke: () => {},
  scale: () => {},
})) as unknown as typeof HTMLCanvasElement.prototype.getContext;
