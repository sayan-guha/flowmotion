import { describe, expect, it } from 'vitest';
import { Easing, interpolate, interpolateColors } from '../../src/core/index.js';

describe('interpolate', () => {
  it('performs linear interpolation across single and multiple segments', () => {
    expect(interpolate(0, [0, 10], [0, 100])).toBe(0);
    expect(interpolate(5, [0, 10], [0, 100])).toBe(50);
    expect(interpolate(15, [0, 10, 20], [0, 100, 0])).toBe(50);
  });

  it('respects clamp, extend, and identity extrapolation', () => {
    expect(
      interpolate(-5, [0, 10], [0, 100], { extrapolateLeft: 'clamp' }),
    ).toBe(0);
    expect(
      interpolate(15, [0, 10], [0, 100], { extrapolateRight: 'clamp' }),
    ).toBe(100);
    expect(
      interpolate(15, [0, 10], [0, 100], { extrapolateRight: 'extend' }),
    ).toBe(150);
    expect(
      interpolate(-5, [0, 10], [0, 100], { extrapolateLeft: 'identity' }),
    ).toBe(-5);
  });

  it('applies easing functions cleanly', () => {
    const mid = interpolate(5, [0, 10], [0, 100], { easing: Easing.quad });
    expect(mid).toBeCloseTo(25, 5);
    const out = interpolate(0.5, [0, 1], [0, 1], { easing: Easing.easeOut });
    expect(out).toBeGreaterThan(0.5);
  });

  it('throws on invalid ranges', () => {
    expect(() => interpolate(1, [0], [0])).toThrow();
    expect(() => interpolate(1, [0, 10], [0, 5, 10])).toThrow();
    expect(() => interpolate(1, [10, 0], [0, 10])).toThrow();
  });
});

describe('interpolateColors', () => {
  it('interpolates hex and rgba colors cleanly', () => {
    expect(interpolateColors(0, [0, 10], ['#000000', '#ffffff'])).toBe(
      'rgba(0, 0, 0, 1)',
    );
    expect(interpolateColors(5, [0, 10], ['#000000', '#ffffff'])).toBe(
      'rgba(128, 128, 128, 1)',
    );
    expect(
      interpolateColors(5, [0, 10], ['rgba(255, 0, 0, 0)', 'rgba(255, 0, 0, 1)']),
    ).toBe('rgba(255, 0, 0, 0.5)');
  });
});
