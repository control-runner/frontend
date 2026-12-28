import { BRANDS, type TVDevice } from '@/entities/tv/domain/tv';
import { t } from '@/shared/i18n';
import { isPrivateIPv4 } from '@/shared/isPrivateIPv4';
import type { LocalProfile, Profile, ProfileStorage } from './profile';

export interface Data {
  profiles: LocalProfile[];
  active: string;
  owner: string | null;
  deleted: string[];
  guestEmpty: string[];
}

interface Index extends Omit<Data, 'profiles'> {
  ids: string[];
  slots: string[];
}

export class ProfileStorageError extends Error {}

const key = 'profiles.index';
const legacy = 'tvs.roku';

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error(t('Los perfiles no son válidos.'));
}

function isId(id: string) {
  return (
    typeof id === 'string' &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
  );
}

function idsValid(ids: string[]) {
  return (
    Array.isArray(ids) && ids.every(isId) && new Set(ids).size === ids.length
  );
}

export function validTvs(tvs: TVDevice[]) {
  check(Array.isArray(tvs));
  const result = tvs.map((tv: TVDevice) => {
    check(
      tv &&
        Object.hasOwn(BRANDS, tv.brandId) &&
        typeof tv.id === 'string' &&
        tv.id &&
        typeof tv.name === 'string' &&
        typeof tv.host === 'string' &&
        isPrivateIPv4(tv.host) &&
        typeof tv.isDefault === 'boolean',
    );
    const { id, name, host, brandId, isDefault } = tv;
    return { id, name, host, brandId, isDefault };
  });
  check(
    new Set(result.map((tv) => tv.id)).size === result.length &&
      result.filter((tv) => tv.isDefault).length <= 1,
  );
  return result;
}

function checkedProfile(profile: Profile, dirty: boolean): LocalProfile {
  check(
    profile &&
      isId(profile.id) &&
      typeof profile.name === 'string' &&
      profile.name.trim() &&
      profile.name.length <= 40 &&
      Number.isSafeInteger(profile.version) &&
      profile.version >= 0 &&
      typeof dirty === 'boolean' &&
      (dirty || profile.version > 0),
  );
  const { id, name, version, tvs } = profile;
  return { id, name, version, dirty, tvs: validTvs(tvs) };
}

export function fromServer(profiles?: Profile[]) {
  check(Array.isArray(profiles));
  const result = profiles.map((p) => checkedProfile(p, false));
  check(idsValid(result.map((p) => p.id)));
  for (const p of result) {
    check(
      p.tvs.length <= 50 &&
        p.tvs.every(
          (tv) => tv.name.trim() && tv.name.length <= 100 && tv.id.length <= 64,
        ),
    );
  }
  return result;
}

export function persistence(storage: ProfileStorage, uuid: () => string) {
  let slots = new Map<LocalProfile, string>();

  function forget(key: string) {
    void storage.deleteItemAsync(key).catch(() => undefined);
  }

  function save(data: Data) {
    const next = new Map<LocalProfile, string>();
    try {
      for (const p of data.profiles) {
        const slot = slots.get(p) ?? uuid();
        next.set(p, slot);
        if (!slots.has(p))
          storage.setItem('profile.' + slot, JSON.stringify(p));
      }
      const { active, owner, deleted, guestEmpty } = data;
      const index: Index = {
        active,
        owner,
        deleted,
        guestEmpty,
        ids: data.profiles.map((p) => p.id),
        slots: [...next.values()],
      };
      storage.setItem(key, JSON.stringify(index));
    } catch {
      for (const [p, slot] of next)
        if (!slots.has(p)) forget('profile.' + slot);
      throw new ProfileStorageError(t('No se pudieron guardar los perfiles.'));
    }
    for (const [p, slot] of slots) if (!next.has(p)) forget('profile.' + slot);
    slots = next;
    return data;
  }

  function load(): Data {
    const raw = storage.getItem(key);
    if (raw === null) {
      const old = storage.getItem(legacy);
      const tvs = old === null ? [] : validTvs(JSON.parse(old) as TVDevice[]);
      const active = uuid();
      const data = save({
        profiles: [
          { id: active, name: t('Casa'), version: 0, dirty: true, tvs },
        ],
        active,
        owner: null,
        deleted: [],
        guestEmpty: [],
      });
      if (old !== null) forget(legacy);
      return data;
    }
    const {
      ids,
      slots: keys,
      active,
      owner,
      deleted,
      guestEmpty,
    } = JSON.parse(raw) as Index;
    check(
      idsValid(ids) &&
        ids.includes(active) &&
        idsValid(keys) &&
        keys.length === ids.length &&
        idsValid(deleted) &&
        !deleted.some((id) => ids.includes(id)) &&
        idsValid(guestEmpty) &&
        guestEmpty.every((id) => ids.includes(id)) &&
        (owner === null || (typeof owner === 'string' && owner.length > 0)),
    );
    const profiles = ids.map((id, i) => {
      const raw = storage.getItem('profile.' + keys[i]);
      check(raw !== null);
      const p = JSON.parse(raw) as LocalProfile;
      check(p?.id === id && (owner || p.version === 0));
      if (guestEmpty.includes(id)) check(!p.version && !p.tvs.length);
      return checkedProfile(p, p.dirty);
    });
    check(owner || (!deleted.length && !guestEmpty.length));
    slots = new Map(profiles.map((p, i) => [p, keys[i]]));
    return { profiles, active, owner, deleted, guestEmpty };
  }
  return { load, save };
}
