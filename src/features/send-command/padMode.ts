import * as SecureStore from 'expo-secure-store';

export type PadMode = 'cross' | 'touch';
const KEY = 'remote.pad';

export function loadPadMode(): PadMode {
  try {
    return SecureStore.getItem(KEY) === 'touch' ? 'touch' : 'cross';
  } catch {
    return 'cross';
  }
}

/** Si no se puede guardar, el cambio vale hasta salir del control. */
export function savePadMode(mode: PadMode) {
  try {
    SecureStore.setItem(KEY, mode);
  } catch {
    return;
  }
}
