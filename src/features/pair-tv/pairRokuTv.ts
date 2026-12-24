import { profiles } from '@/entities/profile/profiles';
import { RokuHttpAdapter } from '@/entities/tv/adapters/RokuHttpAdapter';
import { loadTvs, saveTvs } from '@/entities/tv/adapters/tvStorage';
import type { TVRemotePort } from '@/entities/tv/domain/ports/TVRemotePort';
import type { TVDevice } from '@/entities/tv/domain/tv';
import { registerTv } from '@/entities/tv/domain/tvRegistry';
import { isPrivateIPv4 } from '@/shared/isPrivateIPv4';

/** Comprueba que haya una Roku en esa IP y la guarda. Devuelve la lista nueva. */
export async function pairRokuTv(
  ip: string,
  createRemote: (host: string) => TVRemotePort = (host) =>
    new RokuHttpAdapter(host),
  signal?: AbortSignal,
): Promise<TVDevice[]> {
  const host = ip.trim();
  if (!isPrivateIPv4(host)) {
    throw new RangeError('La IP debe ser de tu red local');
  }

  const profileId = profiles.getSnapshot().active.id;
  const identity = await createRemote(host).connect();
  if (signal?.aborted || profiles.getSnapshot().active.id !== profileId)
    throw new Error('Se canceló el registro de la TV');
  const tvs = registerTv(loadTvs('roku'), {
    ...identity,
    brandId: 'roku',
    host,
  });
  saveTvs('roku', tvs);
  return tvs;
}
