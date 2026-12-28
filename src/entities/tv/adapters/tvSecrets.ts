import * as SecureStore from 'expo-secure-store';
import type { SecretStore, TvSecret } from '../domain/ports/TvSocket';
import type { BrandId } from '../domain/tv';

export function tvSecrets(brandId: BrandId): SecretStore {
  const key = (id: string) => `tv.${brandId}.${id.replace(/[^\w.-]/g, '_')}`;
  return {
    load(id) {
      try {
        const { token, pin } = JSON.parse(
          SecureStore.getItem(key(id)) ?? '{}',
        ) as Partial<TvSecret>;
        return typeof token === 'string' && typeof pin === 'string'
          ? { token, pin }
          : null;
      } catch {
        return null;
      }
    },
    save(id, secret) {
      SecureStore.setItem(key(id), JSON.stringify(secret));
    },
    remove(id) {
      void SecureStore.deleteItemAsync(key(id)).catch(() => undefined);
    },
  };
}
