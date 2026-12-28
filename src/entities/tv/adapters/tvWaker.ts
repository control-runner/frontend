import * as SecureStore from 'expo-secure-store';
import type { FoundTv } from '../domain/tv';
import { tvSocketModule } from './tvSocketModule';

const MAC = /^(?!00:00:00:00:00:00$)[\da-f]{2}([:-][\da-f]{2}){5}$/i;

export function tvWaker(
  { brandId, id, host }: Pick<FoundTv, 'brandId' | 'id' | 'host'>,
  store: Pick<typeof SecureStore, 'getItem' | 'setItem'> = SecureStore,
  signal: Pick<
    NonNullable<typeof tvSocketModule>,
    'wake'
  > | null = tvSocketModule,
) {
  const key = `tv.mac.${brandId}.${id.replace(/[^\w.-]/g, '_')}`;
  return {
    learn(macs: string[] = []) {
      const valid = macs.filter((mac) => MAC.test(mac));
      if (!valid.length) return;
      try {
        store.setItem(key, valid.join(','));
      } catch {}
    },
    wake() {
      try {
        const macs = store.getItem(key)?.split(',');
        if (macs) signal?.wake(host, macs);
      } catch {}
    },
  };
}
