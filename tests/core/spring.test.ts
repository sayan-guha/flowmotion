import { describe, expect, it } from 'vitest';
import { measureSpring, spring } from '../../src/core/index.js';

describe('spring', () => {
  it('starts at `from` before delay and converges toward `to`', () => {
    expect(spring({ frame: 0, fps: 30 })).toBe(0);
    expect(spring({ frame: 5, fps: 30, delay: 10, from: 20, to: 100 })).toBe(20);
    const settled = spring({ frame: 90, fps: 30, from: 0, to: 100 });
    expect(settled).toBeGreaterThan(99);
    expect(settled).toBeLessThanOrEqual(101);
  });

  it('respects overshootClamping', () => {
    for (let f = 0; f <= 60; f++) {
      const val = spring({
        frame: f,
        fps: 30,
        config: { damping: 5, stiffness: 180, overshootClamping: true },
      });
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThanOrEqual(1);
    }
  });

  it('supports reverse and custom durationInFrames', () => {
    const dur = measureSpring({ fps: 30, config: { damping: 12, stiffness: 100 } });
    expect(dur).toBeGreaterThan(5);
    const revStart = spring({ frame: 0, fps: 30, reverse: true });
    const revEnd = spring({ frame: 90, fps: 30, reverse: true });
    expect(revStart).toBe(1);
    expect(revEnd).toBeLessThan(0.02);

    const stretched = spring({ frame: 30, fps: 30, durationInFrames: 30 });
    expect(stretched).toBeGreaterThan(0.95);
  });
});
