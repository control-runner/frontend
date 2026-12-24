import type { BrandId, TVDevice } from './tv';

const isSameTv = (a: TVDevice, b: Pick<TVDevice, 'brandId' | 'id'>) =>
  a.brandId === b.brandId && a.id === b.id;

/** Agrega la TV; si ya estaba, actualiza nombre e IP y conserva su default. */
export function registerTv(
  tvs: TVDevice[],
  newTv: Omit<TVDevice, 'isDefault'>,
): TVDevice[] {
  if (!tvs.some((tv) => isSameTv(tv, newTv))) {
    return [...tvs, { ...newTv, isDefault: false }];
  }
  return tvs.map((tv) => (isSameTv(tv, newTv) ? { ...tv, ...newTv } : tv));
}

/** Marca una TV como default y desmarca las demás de su marca, o la quita. */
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
    return isDefault && tv.brandId === target.brandId
      ? { ...tv, isDefault: false }
      : tv;
  });
}

/** Con default se abre el control; `undefined` significa mostrar la lista. */
export function findDefaultTv(
  tvs: TVDevice[],
  brandId: BrandId,
): TVDevice | undefined {
  return tvs.find((tv) => tv.brandId === brandId && tv.isDefault);
}
