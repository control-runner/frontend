import { useSyncExternalStore } from 'react';

/**
 * `start`: sin cuenta se ve la bienvenida. `guest`: se eligió seguir sin cuenta
 * hasta cerrar la app. `login`: se pidió entrar desde dentro de la app.
 */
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

/** Con una cuenta en el teléfono se entra directo, aunque no haya internet. */
export const needsWelcome = (state: {
  accountsEnabled: boolean;
  owner: string | null;
  entry: Entry;
}) =>
  state.accountsEnabled &&
  (state.entry === 'login' || (!state.owner && state.entry === 'start'));
