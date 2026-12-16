import { beforeEach, describe, expect, it } from 'vitest';
import {
  cancelRender,
  continueRender,
  delayRender,
  getPendingDelays,
  resetDelays,
  waitForAllDelays,
} from '../../src/core/index.js';

describe('delayRender / continueRender', () => {
  beforeEach(() => {
    resetDelays();
  });

  it('resolves immediately when no delays are active', async () => {
    await expect(waitForAllDelays(500)).resolves.toBeUndefined();
  });

  it('waits until all pending handles are continued', async () => {
    const h1 = delayRender('font');
    const h2 = delayRender('img');
    expect(getPendingDelays()).toHaveLength(2);

    let resolved = false;
    const promise = waitForAllDelays(2000).then(() => {
      resolved = true;
    });

    await new Promise((r) => setTimeout(r, 20));
    expect(resolved).toBe(false);

    continueRender(h1);
    await new Promise((r) => setTimeout(r, 20));
    expect(resolved).toBe(false);

    continueRender(h2);
    await promise;
    expect(resolved).toBe(true);
    expect(getPendingDelays()).toHaveLength(0);
  });

  it('rejects when cancelRender is called', async () => {
    delayRender('asset');
    const promise = waitForAllDelays(2000);
    cancelRender(new Error('asset missing'));
    await expect(promise).rejects.toThrow('asset missing');
  });
});
