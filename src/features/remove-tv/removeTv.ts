import { profiles } from '@/entities/profile/profiles';
import type { TVDevice } from '@/entities/tv/domain/tv';

export function removeTv(target: TVDevice, profileId: string) {
  const { active } = profiles.getSnapshot();
  if (active.id !== profileId) return;
  const tvs = active.tvs.filter(
    (tv) => tv.brandId !== target.brandId || tv.id !== target.id,
  );
  if (tvs.length !== active.tvs.length) profiles.saveTvs(tvs);
}
