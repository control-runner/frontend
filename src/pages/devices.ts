import { loadTvs } from '@/entities/tv/adapters/tvStorage';
import type { BrandId, TVDevice } from '@/entities/tv/domain/tv';
import { findDefaultTv } from '@/entities/tv/domain/tvRegistry';
import { errorMessage } from '@/features/send-command/errorMessage';

export function remoteRoute(tv: TVDevice) {
  return { pathname: '/remote', params: { id: tv.id } } as const;
}

export function brandRoute(tvs: TVDevice[], brandId: BrandId) {
  const tv = findDefaultTv(tvs, brandId);
  return tv ? remoteRoute(tv) : '/devices';
}

/** Accesos directos de Inicio: hasta cuatro, sin la que ya sale destacada. */
export const quickTvs = (tvs: TVDevice[]) =>
  tvs.filter((tv) => !tv.isDefault).slice(0, 4);

export function readDevices(): { tvs: TVDevice[]; error?: string } {
  try {
    return { tvs: loadTvs('roku') };
  } catch (error) {
    return { tvs: [], error: errorMessage(error) };
  }
}
