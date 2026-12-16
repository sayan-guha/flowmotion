import { describe, expect, it } from 'vitest';
import { random } from '../../src/core/index.js';

describe('random', () => {
  it('is deterministic for string and numeric seeds and bounded in [0, 1)', () => {
    const a1 = random('particle-1');
    const a2 = random('particle-1');
    const b = random('particle-2');

    expect(a1).toBe(a2);
    expect(a1).not.toBe(b);
    expect(a1).toBeGreaterThanOrEqual(0);
    expect(a1).toBeLessThan(1);

    for (let i = 0; i < 50; i++) {
      const v = random(i);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
