import { useSyncExternalStore } from 'react';

// Whether the animated splash has finished. The Home animations (bars, rings) wait for it, so they play on a
// visible screen and not underneath the splash.
let done = false;
const listeners = new Set<() => void>();

export function markSplashDone(): void {
  if (done) return;
  done = true;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True once the splash is over. */
export function useSplashDone(): boolean {
  return useSyncExternalStore(subscribe, () => done, () => done);
}
