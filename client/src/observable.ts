import { useSyncExternalStore } from 'react';

/** Estado partilhado fora do React, com um hook para o acompanhar. */
export function observable<T extends object>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const get = () => value;
  return {
    get,
    set(change: Partial<T>): void {
      value = { ...value, ...change };
      listeners.forEach((notify) => notify());
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, get, get),
  };
}
