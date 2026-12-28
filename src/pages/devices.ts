import { loadTvs } from '@/entities/tv/adapters/tvStorage';
import type { TVDevice } from '@/entities/tv/domain/tv';
import { findDefaultTv } from '@/entities/tv/domain/tvRegistry';
import { errorMessage } from '@/features/send-command/errorMessage';

export function remoteRoute(tv: TVDevice) {
  return { pathname: '/remote', params: { id: tv.id } } as const;
}

export function mainRoute(tvs: TVDevice[]) {
  const tv = findDefaultTv(tvs);
  return tv ? remoteRoute(tv) : '/devices';
}

export const quickTvs = (tvs: TVDevice[]) =>
  tvs.filter((tv) => !tv.isDefault).slice(0, 4);

export function readDevices(): { tvs: TVDevice[]; error?: string } {
  try {
    return { tvs: loadTvs() };
  } catch (error) {
    return { tvs: [], error: errorMessage(error) };
  }
}
