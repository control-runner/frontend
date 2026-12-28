import type { TVDevice } from './tv';

const isSameTv = (a: TVDevice, b: Pick<TVDevice, 'brandId' | 'id'>) =>
  a.brandId === b.brandId && a.id === b.id;

export function registerTv(
  tvs: TVDevice[],
  newTv: Omit<TVDevice, 'isDefault'>,
): TVDevice[] {
  if (!tvs.some((tv) => isSameTv(tv, newTv))) {
    return [...tvs, { ...newTv, isDefault: false }];
  }
  return tvs.map((tv) => (isSameTv(tv, newTv) ? { ...tv, ...newTv } : tv));
}

export function setDefaultTv(
  tvs: TVDevice[],
  target: Pick<TVDevice, 'brandId' | 'id'>,
  isDefault = true,
): TVDevice[] {
  if (!tvs.some((tv) => isSameTv(tv, target))) {
    throw new Error('La TV no está registrada');
  }
  return tvs.map((tv) => {
    if (isSameTv(tv, target)) return { ...tv, isDefault };
    return isDefault ? { ...tv, isDefault: false } : tv;
  });
}

export function findDefaultTv(tvs: TVDevice[]): TVDevice | undefined {
  return tvs.find((tv) => tv.isDefault);
}
