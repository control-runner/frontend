import { loadTvs, saveTvs } from '@/entities/tv/adapters/tvStorage';
import type { TVDevice } from '@/entities/tv/domain/tv';
import { setDefaultTv } from '@/entities/tv/domain/tvRegistry';

export function saveDefaultTv(
  target: Pick<TVDevice, 'brandId' | 'id'>,
  isDefault = true,
): TVDevice[] {
  const tvs = setDefaultTv(loadTvs(), target, isDefault);
  saveTvs(tvs);
  return tvs;
}
