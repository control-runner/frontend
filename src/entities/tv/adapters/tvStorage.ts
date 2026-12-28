import { profiles } from '@/entities/profile/profiles';
import type { TVDevice } from '../domain/tv';

export function loadTvs(): TVDevice[] {
  return profiles.getSnapshot().active.tvs;
}

export function saveTvs(tvs: TVDevice[]): void {
  profiles.saveTvs(tvs);
}
