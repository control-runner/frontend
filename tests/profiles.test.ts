import { expect, it, mock } from 'bun:test';
import { createProfileStore } from '@/entities/profile/store';
import type {
  Profile,
  ProfileApi,
  ProfileStorage,
} from '@/entities/profile/profile';

const tv = {
  brandId: 'roku',
  name: 'Sala',
  id: '12',
  host: '192.168.1.2',
  isDefault: true,
} as const;
const remote: Profile = {
  id: crypto.randomUUID(),
  name: 'Campo',
  tvs: [],
  version: 2,
};

function phone() {
  const files = new Map<string, string>();
  const storage: ProfileStorage = {
    getItem: (key) => files.get(key) ?? null,
    setItem: (key, value) => {
      files.set(key, value);
    },
    deleteItemAsync: async (key) => {
      files.delete(key);
    },
  };
  const restore = () => createProfileStore(storage, () => crypto.randomUUID());
  return { files, storage, restore, store: restore() };
}

function server(initial: Profile[] = []) {
  const rows = new Map(initial.map((p) => [p.id, p]));
  return {
    list: mock(async () => ({ status: 200, profiles: [...rows.values()] })),
    put: mock(
      async (p: Profile): Promise<{ status: number; version?: number }> => {
        const version = p.version + 1;
        rows.set(p.id, { ...p, version });
        return { status: 200, version };
      },
    ),
    remove: mock(async (id: string) => ({
      status: rows.delete(id) ? 204 : 404,
    })),
  } satisfies ProfileApi;
}

it('migra tvs.roku a Casa sin perder la default, solo tras guardar el índice', () => {
  const { files, storage, store, restore } = phone();
  files.set('tvs.roku', JSON.stringify([tv]));
  const write = storage.setItem;
  storage.setItem = (key, value) => {
    if (key === 'profiles.index') throw new Error();
    write(key, value);
  };
  expect(store.getSnapshot).toThrow();
  expect(files.has('tvs.roku')).toBe(true);
  storage.setItem = write;
  expect(store.getSnapshot().active).toMatchObject({
    name: 'Casa',
    tvs: [tv],
    version: 0,
    dirty: true,
  });
  expect(files.has('tvs.roku')).toBe(false);
  expect(restore().getSnapshot()).toEqual(store.getSnapshot());
});

it('mantiene las teles separadas, rechaza nombres inválidos y protege el último perfil', () => {
  const { store, restore } = phone();
  store.saveTvs([tv]);
  const first = store.getSnapshot().active.id;
  expect(() => store.create('   ')).toThrow();
  expect(() => store.rename(first, 'x'.repeat(41))).toThrow();
  store.create(' Otro ');
  const second = store.getSnapshot().active;
  expect(second).toMatchObject({ name: 'Otro', tvs: [] });
  store.select(first);
  expect(restore().getSnapshot().active.tvs).toEqual([tv]);
  store.remove(first);
  expect(() => store.remove(second.id)).toThrow();
});

it('al entrar sube las teles locales y omite perfiles vacíos si hay remotos', async () => {
  const { store, restore } = phone();
  store.saveTvs([tv]);
  store.create('Vacío');
  const api = server([remote]);
  await store.login('a', api);
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(api.put.mock.calls[0][0]).toMatchObject({ tvs: [tv], version: 0 });
  expect(restore().getSnapshot()).toMatchObject({
    owner: 'a',
    pending: false,
    profiles: [
      { name: 'Casa', tvs: [tv], version: 1, dirty: false },
      { ...remote, dirty: false },
    ],
  });
});

it('no sube datos ni borrados de otra cuenta y no duplica Casa al reintentar sin red', async () => {
  const { store, restore } = phone();
  store.saveTvs([tv]);
  await store.login('a', server());
  const api = server([remote]);
  api.list.mockRejectedValueOnce(new Error());
  await store.login('b', api);
  expect(store.getSnapshot().active.tvs).toEqual([]);
  const restarted = restore();
  await restarted.login('b', api);
  expect(api.put).not.toHaveBeenCalled();
  expect(api.remove).not.toHaveBeenCalled();
  expect(restarted.getSnapshot().profiles).toEqual([
    { ...remote, dirty: false },
  ]);
});

it('200 conserva la edición en vuelo y la envía después sin solapar peticiones', async () => {
  const { store, restore } = phone();
  const api = server();
  const start = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<{ status: number; version: number }>();
  api.put.mockImplementationOnce(() => {
    start.resolve();
    return finish.promise;
  });
  const login = store.login('a', api);
  await start.promise;
  store.saveTvs([tv]);
  expect(api.put).toHaveBeenCalledTimes(1);
  finish.resolve({ status: 200, version: 1 });
  await login;
  expect(api.put.mock.calls[1][0]).toMatchObject({ version: 1, tvs: [tv] });
  expect(restore().getSnapshot().active).toMatchObject({
    version: 2,
    tvs: [tv],
    dirty: false,
  });
});

for (const status of [401, 422, 0]) {
  it(
    'mantiene cambios pendientes ante ' + (status || 'fallo de red'),
    async () => {
      const { store, restore } = phone();
      const api = server();
      store.saveTvs([tv]);
      if (status) api.put.mockResolvedValueOnce({ status });
      else api.put.mockRejectedValueOnce(new Error());
      await store.login('a', api);
      const { notice, expired } = store.getSnapshot();
      expect(expired).toBe(status === 401);
      expect(Boolean(notice)).toBe(Boolean(status));
      expect(restore().getSnapshot()).toMatchObject({
        pending: true,
        active: { tvs: [tv], version: 0 },
      });
      if (expired) {
        await store.sync();
        expect(api.put).toHaveBeenCalledTimes(1);
      }
    },
  );
}

it('409 avisa y usa el perfil del servidor', async () => {
  const { store } = phone();
  const api = server([remote]);
  await store.login('a', api);
  api.put.mockResolvedValueOnce({ status: 409 });
  store.rename(remote.id, 'Otro');
  await store.sync();
  expect(store.getSnapshot()).toMatchObject({
    active: remote,
    pending: false,
    notice: expect.stringContaining('servidor'),
  });
  store.clearNotice();
  expect(store.getSnapshot().notice).toBe('');
  api.put.mockResolvedValueOnce({ status: 409 });
  store.rename(remote.id, 'Segundo cambio');
  await store.sync();
  expect(store.getSnapshot().notice).toContain('servidor');
});

it('antes de eliminar la cuenta espera la confirmación y la edición en vuelo', async () => {
  const { store } = phone();
  const api = server([remote]);
  await store.login('a', api);
  const response = Promise.withResolvers<{ status: number; version: number }>();
  api.put.mockReturnValueOnce(response.promise);
  store.rename(remote.id, 'Oficina');
  await Promise.resolve();
  store.saveTvs([tv]);
  const pause = store.pauseForDeletion();
  response.resolve({ status: 200, version: 3 });
  expect(await pause).toBe(api);
  expect(api.put.mock.calls[1][0]).toMatchObject({ version: 3, tvs: [tv] });
  expect(store.getSnapshot().active).toMatchObject({
    version: 4,
    dirty: false,
    tvs: [tv],
  });
});

it('404 retira un perfil previamente subido aunque fuera el único', async () => {
  const { store } = phone();
  const api = server([remote]);
  await store.login('a', api);
  await api.remove(remote.id);
  api.put.mockResolvedValueOnce({ status: 404 });
  store.rename(remote.id, 'Otro');
  await store.sync();
  expect(store.getSnapshot().active).toMatchObject({ name: 'Casa', tvs: [] });
});

for (const status of [204, 404]) {
  it('persiste la marca de borrado hasta recibir ' + status, async () => {
    const { store, restore } = phone();
    const api = server([remote]);
    store.saveTvs([tv]);
    await store.login('a', api);
    api.remove.mockRejectedValueOnce(new Error());
    store.remove(remote.id);
    await store.sync();
    const restarted = restore();
    expect(restarted.getSnapshot().pending).toBe(true);
    if (status === 404) await api.remove(remote.id);
    await restarted.login('a', api);
    expect(restarted.getSnapshot().pending).toBe(false);
    expect(restarted.getSnapshot().profiles).toHaveLength(1);
    expect(api.remove).toHaveBeenLastCalledWith(remote.id);
  });
}

it('ignora la descarga que termina tras cerrar sesión', async () => {
  const { store, restore } = phone();
  const api = server([remote]);
  const response = Promise.withResolvers<{
    status: number;
    profiles: Profile[];
  }>();
  api.list.mockReturnValueOnce(response.promise);
  const login = store.login('a', api);
  await Promise.resolve();
  expect(api.list).toHaveBeenCalledTimes(1);
  store.logout();
  response.resolve({ status: 200, profiles: [remote] });
  await login;
  expect(restore().getSnapshot()).toMatchObject({
    owner: null,
    profiles: [{ name: 'Casa', tvs: [] }],
  });
  expect(api.put).not.toHaveBeenCalled();
});

it('una descarga con host público no reemplaza el perfil guardado', async () => {
  const { store } = phone();
  const api = server([remote]);
  await store.login('a', api);
  api.list.mockResolvedValueOnce({
    status: 200,
    profiles: [{ ...remote, version: 3, tvs: [{ ...tv, host: '8.8.8.8' }] }],
  });
  await store.sync();
  expect(store.getSnapshot().active).toMatchObject(remote);
});

it('conserva una edición hecha durante la descarga y no revive un perfil borrado', async () => {
  const { store } = phone();
  const api = server([remote]);
  store.saveTvs([tv]);
  await store.login('a', api);
  const { active, profiles } = store.getSnapshot();
  const response = Promise.withResolvers<{
    status: number;
    profiles: Profile[];
  }>();
  api.list.mockReturnValueOnce(response.promise);
  const sync = store.sync();
  await Promise.resolve();
  store.rename(active.id, 'Sala');
  store.remove(remote.id);
  response.resolve({ status: 200, profiles });
  await sync;
  expect(store.getSnapshot().profiles).toEqual([
    { ...active, name: 'Sala', version: 2, dirty: false },
  ]);
  expect(api.remove).toHaveBeenCalledWith(remote.id);
});

it('ignora un PUT tardío tras salir y entrar con otra cuenta', async () => {
  const { store, restore } = phone();
  store.saveTvs([tv]);
  const first = server();
  const second = server([remote]);
  const response = Promise.withResolvers<{ status: number; version: number }>();
  first.put.mockReturnValueOnce(response.promise);
  const sending = store.login('a', first);
  await Promise.resolve();
  expect(first.put).toHaveBeenCalledTimes(1);
  store.logout();
  const next = store.login('b', second);
  response.resolve({ status: 200, version: 1 });
  await Promise.all([sending, next]);
  expect(first.list).not.toHaveBeenCalled();
  expect(second.put).not.toHaveBeenCalled();
  expect(restore().getSnapshot()).toMatchObject({
    owner: 'b',
    profiles: [remote],
  });
});

it('mantiene las teles migradas sobre el límite y permite reducir la lista', () => {
  const { store, files } = phone();
  const tvs = Array.from({ length: 51 }, (_, i) => ({
    ...tv,
    id: String(i),
    isDefault: i === 0,
  }));
  files.set('tvs.roku', JSON.stringify(tvs));
  expect(store.getSnapshot().active.tvs).toEqual(tvs);
  expect(() => store.saveTvs([...tvs, { ...tv, id: 'otra' }])).toThrow(
    '50 teles',
  );
  store.saveTvs(tvs.slice(0, 50));
  expect(store.getSnapshot().active.tvs).toEqual(tvs.slice(0, 50));
});
