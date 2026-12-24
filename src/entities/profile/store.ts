import type { TVDevice } from '@/entities/tv/domain/tv';
import { t } from '@/shared/i18n';
import type {
  LocalProfile,
  ProfileApi,
  ProfileState,
  ProfileStorage,
} from './profile';
import {
  fromServer,
  persistence,
  validTvs,
  ProfileStorageError,
  type Data,
} from './persistence';

export class ProfileValidationError extends RangeError {}

function profileName(name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 40)
    throw new ProfileValidationError(
      t('Escribe un nombre de 1 a 40 caracteres.'),
    );
  return trimmed;
}

export function createProfileStore(
  storage: ProfileStorage,
  uuid: () => string,
) {
  const disk = persistence(storage, uuid);
  const listeners = new Set<() => void>();
  let data: Data;
  let state: ProfileState;
  let session: { api: ProfileApi } | undefined;
  let running: Promise<void> | undefined;
  let queued = false;

  function fresh(name = t('Casa')): LocalProfile {
    return { id: uuid(), name, tvs: [], version: 0, dirty: true };
  }

  function snapshot(notice = '', expired = false): ProfileState {
    const { profiles, owner, active, deleted } = data;
    return {
      profiles,
      owner,
      notice,
      expired,
      active: profiles.find((p) => p.id === active) ?? profiles[0],
      pending: deleted.length > 0 || profiles.some((p) => p.dirty),
    };
  }

  function getSnapshot() {
    if (!state) {
      data = disk.load();
      state = snapshot();
    }
    return state;
  }

  function publish(notice = state.notice, expired = state.expired) {
    state = snapshot(notice, expired);
    for (const fn of listeners) fn();
  }

  function commit(changes: Partial<Data>) {
    const next = { ...data, ...changes };
    if (!next.profiles.length) {
      const casa = fresh();
      next.profiles = [casa];
      next.guestEmpty = next.owner ? [casa.id] : [];
    }
    if (!next.profiles.some((p) => p.id === next.active))
      next.active = next.profiles[0].id;
    data = disk.save(next);
    publish();
  }

  function edit(
    id: string,
    changes: Partial<Pick<LocalProfile, 'name' | 'tvs'>>,
  ) {
    const current = data.profiles.find((p) => p.id === id);
    if (!current)
      throw new ProfileValidationError(t('Ya no existe ese perfil.'));
    commit({
      profiles: data.profiles.map((p) =>
        p === current ? { ...p, ...changes, dirty: true } : p,
      ),
      guestEmpty: data.guestEmpty.filter((key) => key !== id),
    });
    void sync();
  }

  function pause() {
    session = undefined;
    queued = false;
  }

  function expire() {
    getSnapshot();
    pause();
    publish(t('Vuelve a iniciar sesión para sincronizar tus perfiles.'), true);
  }

  function logout() {
    getSnapshot();
    pause();
    const casa = fresh();
    commit({
      owner: null,
      profiles: [casa],
      active: casa.id,
      deleted: [],
      guestEmpty: [],
    });
    publish('', false);
  }

  function login(owner: string, api: ProfileApi) {
    if (!owner) throw new Error(t('No se pudo validar la cuenta.'));
    getSnapshot();
    pause();
    if (data.owner && data.owner !== owner) logout();
    if (!data.owner) {
      commit({
        owner,
        guestEmpty: data.profiles.filter((p) => !p.tvs.length).map((p) => p.id),
      });
    }
    session = { api };
    publish('', false);
    return sync();
  }

  async function synchronize(current: { api: ProfileApi }) {
    const { api } = current;
    function accept(status: number) {
      if (session !== current) return false;
      if (status === 401) {
        expire();
        return false;
      }
      if (status === 400 || status === 413)
        publish(
          t('Revisa el nombre y las teles del perfil. No se pudo sincronizar.'),
        );
      return true;
    }

    async function download() {
      const response = await api.list();
      if (!accept(response.status) || response.status !== 200) return;
      return fromServer(response.profiles);
    }

    const conflicts = new Set<LocalProfile>();
    function merge(remote: LocalProfile[]) {
      const incoming = new Map(remote.map((p) => [p.id, p]));
      const profiles: LocalProfile[] = [];
      for (const local of data.profiles) {
        const other = incoming.get(local.id);
        incoming.delete(local.id);
        if (remote.length && data.guestEmpty.includes(local.id)) continue;
        if (
          local.dirty &&
          (!conflicts.has(local) || (!other && !local.version))
        )
          profiles.push(local);
        else if (other)
          profiles.push(
            other.version === local.version && !local.dirty ? local : other,
          );
      }
      for (const other of incoming.values()) {
        if (!data.deleted.includes(other.id)) profiles.push(other);
      }
      commit({ profiles, guestEmpty: [] });
    }

    if (data.guestEmpty.length) {
      const remote = await download();
      if (!remote || session !== current) return;
      merge(remote);
      if (!data.profiles.some((p) => p.dirty) && !data.deleted.length) return;
    }

    for (const id of data.deleted) {
      const { status } = await api.remove(id);
      if (!accept(status)) return;
      if (status === 204 || status === 404)
        commit({ deleted: data.deleted.filter((key) => key !== id) });
    }

    for (const sent of data.profiles) {
      if (!sent.dirty || !data.profiles.includes(sent)) continue;
      const { id, version, name, tvs } = sent;
      const result = await api.put({ id, version, name, tvs });
      if (!accept(result.status)) return;
      const latest = data.profiles.find((p) => p.id === id);
      if (!latest) continue;
      switch (result.status) {
        case 200: {
          const saved = result.version;
          if (saved !== version + 1) throw new Error('Versión no válida.');
          commit({
            profiles: data.profiles.map((p) =>
              p === latest
                ? { ...latest, version: saved, dirty: latest !== sent }
                : p,
            ),
          });
          break;
        }
        case 404:
          if (version > 0) {
            commit({ profiles: data.profiles.filter((p) => p.id !== id) });
            if (data.guestEmpty.length) queued = true;
          }
          break;
        case 409:
          conflicts.add(sent);
          publish(
            t(
              'El perfil cambió en otro dispositivo. Se usará la versión del servidor.',
            ),
          );
          break;
        case 422:
          publish(
            t('La cuenta admite hasta 10 perfiles. Quedan cambios sin subir.'),
          );
          break;
      }
    }
    const remote = await download();
    if (remote && session === current) merge(remote);
  }

  function sync(): Promise<void> {
    if (!session) return Promise.resolve();
    queued = true;
    running ??= Promise.resolve().then(async () => {
      while (queued && session) {
        queued = false;
        const current = session;
        try {
          await synchronize(current);
        } catch (error) {
          if (session === current && error instanceof ProfileStorageError)
            publish(error.message);
        }
      }
      running = undefined;
    });
    return running;
  }

  return {
    getSnapshot,
    async pauseForDeletion() {
      await running;
      const api = session?.api;
      pause();
      return api;
    },
    clearNotice() {
      if (state.notice) publish('');
    },
    expire,
    logout,
    login,
    sync,
    subscribe(this: void, fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    create(name: string) {
      const { profiles } = getSnapshot();
      if (profiles.length >= 10)
        throw new ProfileValidationError(t('Puedes tener hasta 10 perfiles.'));
      const profile = fresh(profileName(name));
      commit({ profiles: [...profiles, profile], active: profile.id });
      void sync();
    },
    select(id: string) {
      if (!getSnapshot().profiles.some((p) => p.id === id))
        throw new ProfileValidationError(t('Ya no existe ese perfil.'));
      commit({ active: id });
      void sync();
    },
    rename(id: string, name: string) {
      getSnapshot();
      edit(id, { name: profileName(name) });
    },
    remove(id: string) {
      const { profiles, owner } = getSnapshot();
      if (!profiles.some((p) => p.id === id)) return;
      if (profiles.length === 1)
        throw new ProfileValidationError(
          t('No puedes eliminar el último perfil.'),
        );
      commit({
        profiles: profiles.filter((p) => p.id !== id),
        deleted: owner ? [...data.deleted, id] : [],
        guestEmpty: data.guestEmpty.filter((key) => key !== id),
      });
      void sync();
    },
    saveTvs(tvs: TVDevice[]) {
      const { active } = getSnapshot();
      if (tvs.length > 50 && tvs.length >= active.tvs.length)
        throw new ProfileValidationError(
          t('Cada perfil admite hasta 50 teles.'),
        );
      edit(active.id, { tvs: validTvs(tvs) });
    },
  };
}
