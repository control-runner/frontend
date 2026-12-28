import { profiles } from '@/entities/profile/profiles';
import { tvSecrets } from '@/entities/tv/adapters/tvSecrets';
import type { TVDevice } from '@/entities/tv/domain/tv';

export function removeTv({ brandId, id }: TVDevice, profileId: string) {
  const { active } = profiles.getSnapshot();
  if (active.id !== profileId) return;
  const isTarget = (tv: TVDevice) => tv.brandId === brandId && tv.id === id;
  const tvs = active.tvs.filter((tv) => !isTarget(tv));
  if (tvs.length === active.tvs.length) return;
  profiles.saveTvs(tvs);
  if (!profiles.getSnapshot().profiles.some((p) => p.tvs.some(isTarget)))
    tvSecrets(brandId).remove(id);
}
