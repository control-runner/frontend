import { createProfileStore } from '@/entities/profile/store';
import { beforeEach, describe, expect, it, mock } from 'bun:test';
import {
  TVRemoteError,
  type TVRemotePort,
} from '@/entities/tv/domain/ports/TVRemotePort';
import type { BrandId } from '@/entities/tv/domain/tv';
import { findDefaultTv } from '@/entities/tv/domain/tvRegistry';
import { isPrivateIPv4 } from '@/shared/isPrivateIPv4';

const store = new Map<string, string>();
const storage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  deleteItemAsync: async (key: string) => {
    store.delete(key);
  },
};

function resetPhone() {
  const profiles = createProfileStore(storage, () => crypto.randomUUID());
  void mock.module('@/entities/profile/profiles', () => ({
    profiles,
    useProfiles: profiles.getSnapshot,
  }));
  return profiles;
}

void mock.module('expo-secure-store', () => storage);
void mock.module('expo', () => ({
  requireOptionalNativeModule: () => null,
}));
resetPhone();
const { removeTv } = await import('@/features/remove-tv/removeTv');
const { loadTvs } = await import('@/entities/tv/adapters/tvStorage');
const { pairTv } = await import('@/features/pair-tv/pairTv');
const { saveDefaultTv } =
  await import('@/features/set-default-tv/saveDefaultTv');
const { mainRoute, quickTvs, readDevices } = await import('@/pages/devices');

type Pairing = NonNullable<Parameters<typeof pairTv>[1]>;
const remoteFor = (
  id: string,
  name = id,
  brandId: BrandId = 'roku',
): Pairing => ({
  identify: (host) => Promise.resolve({ id, name, brandId, host }),
  connectTo: () =>
    ({
      connect: () => Promise.resolve({ id, name }),
      disconnect: () => Promise.resolve(),
    }) as TVRemotePort,
});

const defaultIds = () =>
  loadTvs()
    .filter((tv) => tv.isDefault)
    .map((tv) => tv.id);

beforeEach(() => {
  store.clear();
  resetPhone();
});

describe('teles del perfil', () => {
  it('abre la lista sin predeterminada y después navega solo con la serie', async () => {
    expect(mainRoute([])).toBe('/devices');
    await pairTv('192.168.1.10', remoteFor('sala'));
    await pairTv('192.168.1.11', remoteFor('cuarto'));
    expect(mainRoute(readDevices().tvs)).toBe('/devices');
    saveDefaultTv({ brandId: 'roku', id: 'cuarto' });
    expect(mainRoute(readDevices().tvs)).toEqual({
      pathname: '/remote',
      params: { id: 'cuarto' },
    });
  });

  it('avisa si la lista está dañada y no la sobrescribe al agregar', async () => {
    const invalidHost = JSON.stringify([
      {
        brandId: 'roku',
        id: '1',
        name: 'Sala',
        isDefault: true,
        host: '8.8.8.8',
      },
    ]);
    for (const value of ['{', 'null', '{}', '[null]', invalidHost]) {
      resetPhone();
      store.set('tvs.roku', value);
      expect(readDevices()).toEqual({
        tvs: [],
        error: expect.stringContaining('guardadas'),
      });
      await expect(pairTv('192.168.1.10', remoteFor('sala'))).rejects.toThrow();
      expect(store.get('tvs.roku')).toBe(value);
    }
  });

  it('no guarda una respuesta que llega tras salir de la lista', async () => {
    const request = new AbortController();
    const pending = pairTv('192.168.1.10', {
      ...remoteFor('sala'),
      signal: request.signal,
    });
    request.abort();
    await expect(pending).rejects.toThrow('canceló');
    expect(loadTvs()).toEqual([]);
  });

  it('elimina la predeterminada sin elegir otra ni borrar la misma serie de otro perfil', async () => {
    const profiles = resetPhone();
    await pairTv('192.168.1.10', remoteFor('sala'));
    await pairTv('192.168.1.11', remoteFor('cuarto'));
    const [tv] = saveDefaultTv({ brandId: 'roku', id: 'sala' });
    const first = profiles.getSnapshot().active.id;
    removeTv(tv, first);
    expect(loadTvs().map((tv) => tv.id)).toEqual(['cuarto']);
    expect(defaultIds()).toEqual([]);
    profiles.create('Campo');
    await pairTv('192.168.1.10', remoteFor('sala'));
    removeTv(tv, first);
    expect(loadTvs().map((tv) => tv.id)).toEqual(['sala']);
  });

  it('no registra una TV si el perfil cambia durante la conexión', async () => {
    const profiles = resetPhone();
    const pairing = pairTv('192.168.1.10', remoteFor('sala'));
    profiles.create('Otro');
    await expect(pairing).rejects.toThrow('canceló');
    expect(profiles.getSnapshot().profiles.map((p) => p.tvs)).toEqual([[], []]);
  });

  it('guarda N teles y ninguna es default hasta elegirla', async () => {
    await pairTv(' 192.168.1.10 ', remoteFor('sala'));
    await pairTv('192.168.1.11', remoteFor('cuarto'));
    await pairTv('192.168.1.12', remoteFor('cocina'));

    expect(loadTvs().map((tv) => [tv.id, tv.host])).toEqual([
      ['sala', '192.168.1.10'],
      ['cuarto', '192.168.1.11'],
      ['cocina', '192.168.1.12'],
    ]);
    expect(findDefaultTv(loadTvs())).toBeUndefined();
  });

  it('mantiene una sola default al cambiarla', async () => {
    await pairTv('192.168.1.10', remoteFor('sala'));
    await pairTv('192.168.1.11', remoteFor('cuarto'));

    saveDefaultTv({ brandId: 'roku', id: 'sala' });
    expect(defaultIds()).toEqual(['sala']);
    saveDefaultTv({ brandId: 'roku', id: 'cuarto' });
    expect(defaultIds()).toEqual(['cuarto']);
    expect(findDefaultTv(loadTvs())?.id).toBe('cuarto');
  });

  it('si cambia la IP actualiza la misma TV y conserva la default', async () => {
    await pairTv('192.168.1.10', remoteFor('sala'));
    saveDefaultTv({ brandId: 'roku', id: 'sala' });

    await pairTv('192.168.1.50', remoteFor('sala', 'Sala nueva'));

    expect(loadTvs()).toEqual([
      {
        id: 'sala',
        name: 'Sala nueva',
        brandId: 'roku',
        host: '192.168.1.50',
        isDefault: true,
      },
    ]);
  });

  it('una default inexistente falla sin perder la actual', async () => {
    await pairTv('192.168.1.10', remoteFor('sala'));
    saveDefaultTv({ brandId: 'roku', id: 'sala' });

    expect(() => saveDefaultTv({ brandId: 'roku', id: 'otra' })).toThrow();
    expect(defaultIds()).toEqual(['sala']);
  });

  it('quitar la predeterminada vuelve a mostrar la lista y no toca las demás', async () => {
    resetPhone();
    await pairTv('192.168.1.10', remoteFor('sala'));
    await pairTv('192.168.1.11', remoteFor('cuarto'));
    saveDefaultTv({ brandId: 'roku', id: 'sala' });
    saveDefaultTv({ brandId: 'roku', id: 'cuarto' }, false);
    expect(defaultIds()).toEqual(['sala']);
    expect(quickTvs(loadTvs()).map((tv) => tv.id)).toEqual(['cuarto']);
    saveDefaultTv({ brandId: 'roku', id: 'sala' }, false);
    expect(defaultIds()).toEqual([]);
    expect(quickTvs(loadTvs())).toHaveLength(2);
    expect(mainRoute(readDevices().tvs)).toBe('/devices');
  });

  it('mezcla marcas en una lista con una sola predeterminada', async () => {
    await pairTv('192.168.1.10', remoteFor('sala'));
    await pairTv('192.168.1.11', remoteFor('q80', 'Samsung', 'samsung'));
    await pairTv('192.168.1.12', remoteFor('c3', 'LG', 'lg'));
    saveDefaultTv({ brandId: 'roku', id: 'sala' });
    saveDefaultTv({ brandId: 'samsung', id: 'q80' });
    expect(loadTvs().map((tv) => tv.brandId)).toEqual([
      'roku',
      'samsung',
      'lg',
    ]);
    expect(defaultIds()).toEqual(['q80']);
  });

  it('olvida el permiso de la tele solo cuando ningún perfil la usa', async () => {
    const profiles = resetPhone();
    const first = profiles.getSnapshot().active.id;
    store.set('tv.lg.c3', '{}');
    const [tv] = await pairTv('192.168.1.12', remoteFor('c3', 'LG', 'lg'));
    profiles.create('Campo');
    await pairTv('192.168.1.12', remoteFor('c3', 'LG', 'lg'));
    removeTv(tv, profiles.getSnapshot().active.id);
    expect(store.has('tv.lg.c3')).toBe(true);
    profiles.select(first);
    removeTv(tv, first);
    expect(store.has('tv.lg.c3')).toBe(false);
  });

  it('no guarda nada si la TV no responde o la IP no es local', async () => {
    const offline: Pairing = {
      identify: () => Promise.reject(new TVRemoteError('unreachable')),
    };

    await expect(pairTv('192.168.1.10', offline)).rejects.toMatchObject({
      code: 'unreachable',
    });
    await expect(pairTv('8.8.8.8', remoteFor('x'))).rejects.toThrow(RangeError);
    expect(loadTvs()).toEqual([]);
  });
});

describe('isPrivateIPv4', () => {
  it('acepta solo IPv4 de red local', () => {
    for (const ip of ['10.0.0.5', '172.16.0.1', '172.31.9.9', '192.168.1.20']) {
      expect(isPrivateIPv4(ip)).toBe(true);
    }
    for (const ip of [
      '',
      '8.8.8.8',
      '172.32.0.1',
      '192.168.1',
      '192.168.1.256',
      '192.168.01.2',
      '192.168.1.2:80',
      '192.168.1.2/x',
      'tv.local',
    ]) {
      expect(isPrivateIPv4(ip)).toBe(false);
    }
  });
});
