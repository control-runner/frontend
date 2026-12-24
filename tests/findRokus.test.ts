import { expect, it, mock } from 'bun:test';

void mock.module('expo-network', () => ({ getIpAddressAsync: () => '' }));
const { findRokus } = await import('@/features/discover-devices/findRokus');

function network(rokus: Record<string, string>) {
  const asked: string[] = [];
  let active = 0;
  let peak = 0;
  const createRemote = (host: string) => ({
    async connect() {
      asked.push(host);
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      if (!rokus[host]) throw new Error('sin respuesta');
      return { id: host, name: rokus[host] };
    },
  });
  return { asked, createRemote, peak: () => peak };
}
const ip = (value: string) => () => Promise.resolve(value);

it('encuentra las Roku de la red y pregunta una vez a cada dirección ajena', async () => {
  const { asked, createRemote, peak } = network({
    '192.168.11.1': 'Sala',
    '192.168.11.254': 'Cuarto',
  });
  expect(
    await findRokus(
      new AbortController().signal,
      ip('192.168.11.20'),
      createRemote,
    ),
  ).toEqual([
    { id: '192.168.11.254', name: 'Cuarto', host: '192.168.11.254' },
    { id: '192.168.11.1', name: 'Sala', host: '192.168.11.1' },
  ]);
  expect(new Set(asked).size).toBe(253);
  expect(asked).toHaveLength(253);
  expect(asked).not.toContain('192.168.11.20');
  expect(peak()).toBeLessThanOrEqual(48);
});

it('no busca fuera de una red local', async () => {
  for (const value of ['0.0.0.0', '8.8.8.8', '']) {
    const { asked, createRemote } = network({});
    expect(
      await findRokus(new AbortController().signal, ip(value), createRemote),
    ).toBeNull();
    expect(asked).toEqual([]);
  }
  const failing = () => Promise.reject(new Error());
  expect(await findRokus(new AbortController().signal, failing)).toBeNull();
});

it('deja de preguntar al salir de la pantalla', async () => {
  const { asked, createRemote } = network({});
  const request = new AbortController();
  const search = findRokus(request.signal, ip('10.0.0.5'), createRemote);
  await Promise.resolve();
  await Promise.resolve();
  request.abort();
  await search;
  expect(asked.length).toBeLessThan(253);
});
