import { profiles } from '@/entities/profile/profiles';
import type { BrandId, TVDevice } from '../domain/tv';

export function loadTvs(brandId: BrandId): TVDevice[] {
  return profiles
    .getSnapshot()
    .active.tvs.filter((tv) => tv.brandId === brandId);
}

export function saveTvs(brandId: BrandId, tvs: TVDevice[]): void {
  const others = profiles
    .getSnapshot()
    .active.tvs.filter((tv) => tv.brandId !== brandId);
  profiles.saveTvs([...others, ...tvs]);
}
