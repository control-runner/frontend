import { profiles } from '@/entities/profile/profiles';
import { createRemote, identifyTv } from '@/entities/tv/adapters/tvRemotes';
import { loadTvs, saveTvs } from '@/entities/tv/adapters/tvStorage';
import type { PairingOptions } from '@/entities/tv/domain/ports/TvSocket';
import type { TVDevice } from '@/entities/tv/domain/tv';
import { registerTv } from '@/entities/tv/domain/tvRegistry';
import { isPrivateIPv4 } from '@/shared/isPrivateIPv4';

export async function pairTv(
  ip: string,
  {
    signal,
    onPrompt,
    onCode,
    identify = identifyTv,
    connectTo = createRemote,
  }: {
    signal?: AbortSignal;
    onPrompt?: () => void;
    onCode?: PairingOptions['onCode'];
    identify?: typeof identifyTv;
    connectTo?: typeof createRemote;
  } = {},
): Promise<TVDevice[]> {
  const host = ip.trim();
  if (!isPrivateIPv4(host)) {
    throw new RangeError('La IP debe ser de tu red local');
  }

  const profileId = profiles.getSnapshot().active.id;
  const cancelled = () =>
    signal?.aborted || profiles.getSnapshot().active.id !== profileId;
  const { brandId } = await identify(host);
  if (cancelled()) throw new Error('Se canceló el registro de la TV');

  const remote = connectTo(
    { brandId, host },
    { onPrompt, onCode, fresh: true },
  );
  const stop = () => void remote.disconnect();
  signal?.addEventListener('abort', stop);
  try {
    const { id, name } = await remote.connect();
    if (cancelled()) throw new Error('Se canceló el registro de la TV');
    const tvs = registerTv(loadTvs(), { id, name, brandId, host });
    saveTvs(tvs);
    return tvs;
  } finally {
    signal?.removeEventListener('abort', stop);
    stop();
  }
}
