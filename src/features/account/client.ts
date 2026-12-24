import { expoClient } from '@better-auth/expo/client';
import { createAuthClient } from 'better-auth/react';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

function backendUrl() {
  const configured = (
    process.env.EXPO_PUBLIC_API_URL as string | undefined
  )?.trim();
  const host = __DEV__ && Constants.expoConfig?.hostUri;
  try {
    if (configured) {
      const url = new URL(configured);
      if (url.protocol === 'https:' || (__DEV__ && url.protocol === 'http:')) {
        return configured.replace(/\/+$/, '');
      }
    } else if (host) {
      return 'http://' + new URL('http://' + host).hostname + ':3000';
    }
  } catch {
    return;
  }
}

export const baseURL = backendUrl();
export const authClient = baseURL
  ? createAuthClient({
      baseURL,
      fetchOptions: { timeout: 10000 },
      plugins: [
        expoClient({
          scheme: 'controlrunner',
          storagePrefix: 'controlrunner',
          storage: SecureStore,
        }),
      ],
    })
  : null;
