import { useSyncExternalStore } from 'react';

export type Entry = 'start' | 'guest' | 'login';

const listeners = new Set<() => void>();
let entry: Entry = 'start';

export function setEntry(value: Entry) {
  entry = value;
  for (const listener of listeners) listener();
}

export const useEntry = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => entry,
  );

export const needsWelcome = (state: {
  accountsEnabled: boolean;
  owner: string | null;
  entry: Entry;
}) =>
  state.accountsEnabled &&
  (state.entry === 'login' || (!state.owner && state.entry === 'start'));
