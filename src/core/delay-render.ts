interface DelayRecord {
  handle: number;
  label?: string;
}

interface DelayStore {
  nextHandle: number;
  pending: Map<number, DelayRecord>;
  cancelledError: Error | null;
  listeners: Set<() => void>;
}

const GLOBAL_KEY = '__FLOWMOTION_DELAYS__';

function getStore(): DelayStore {
  const g = globalThis as Record<string, unknown>;
  if (!g[GLOBAL_KEY]) {
    g[GLOBAL_KEY] = {
      nextHandle: 1,
      pending: new Map<number, DelayRecord>(),
      cancelledError: null,
      listeners: new Set<() => void>(),
    } satisfies DelayStore;
  }
  return g[GLOBAL_KEY] as DelayStore;
}

function notifyListeners(store: DelayStore): void {
  for (const listener of store.listeners) {
    listener();
  }
}

/**
 * Signals that rendering of the current frame must wait until `continueRender(handle)` is called.
 */
export function delayRender(label?: string): number {
  const store = getStore();
  const handle = store.nextHandle++;
  store.pending.set(handle, { handle, label });
  return handle;
}

/**
 * Resolves a previously created `delayRender` handle.
 */
export function continueRender(handle: number): void {
  const store = getStore();
  if (store.pending.delete(handle)) {
    notifyListeners(store);
  }
}

/**
 * Cancels the active render with an error (for example, when an asset fails to load).
 */
export function cancelRender(error: unknown): void {
  const store = getStore();
  store.cancelledError = error instanceof Error ? error : new Error(String(error));
  store.pending.clear();
  notifyListeners(store);
}

/**
 * Returns currently pending delay descriptors (useful for diagnostics and timeouts).
 */
export function getPendingDelays(): DelayRecord[] {
  return Array.from(getStore().pending.values());
}

/**
 * Clears all pending delays and cancellation errors (used between test cases or resets).
 */
export function resetDelays(): void {
  const store = getStore();
  store.pending.clear();
  store.cancelledError = null;
  notifyListeners(store);
}

/**
 * Waits until all active `delayRender` handles have resolved, or throws on `cancelRender` or timeout.
 */
export function waitForAllDelays(timeoutMs = 30000): Promise<void> {
  const store = getStore();

  if (store.cancelledError) {
    return Promise.reject(store.cancelledError);
  }
  if (store.pending.size === 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      store.listeners.delete(check);
      clearTimeout(timer);
    };

    const check = () => {
      if (settled) return;
      if (store.cancelledError) {
        settled = true;
        cleanup();
        reject(store.cancelledError);
        return;
      }
      if (store.pending.size === 0) {
        settled = true;
        cleanup();
        resolve();
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      store.listeners.delete(check);
      const labels = Array.from(store.pending.values())
        .map((d) => d.label || `handle#${d.handle}`)
        .join(', ');
      reject(new Error(`Timed out after ${timeoutMs}ms waiting for delayRender: ${labels}`));
    }, timeoutMs);

    store.listeners.add(check);
  });
}
