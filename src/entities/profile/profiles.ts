import { uuid } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { createProfileStore } from './store';

export const profiles = createProfileStore(SecureStore, uuid.v4);

export function useProfiles() {
  return useSyncExternalStore(profiles.subscribe, profiles.getSnapshot);
}
