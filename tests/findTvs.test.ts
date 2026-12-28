import { expect, it, mock } from 'bun:test';

void mock.module('expo-network', () => ({ getIpAddressAsync: () => '' }));
void mock.module('expo-secure-store', () => ({}));
void mock.module('expo', () => ({ requireOptionalNativeModule: () => null }));
const { findTvs } = await import('@/features/discover-devices/findTvs');

function network(tvs: Record<string, string>) {
  const asked: string[] = [];
  let active = 0;
  let peak = 0;
  const identify = async (host: string) => {
    asked.push(host);
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    if (!tvs[host]) throw new Error('sin respuesta');
    return { id: host, name: tvs[host], brandId: 'lg' as const, host };
  };
  return { asked, identify, peak: () => peak };
}
const ip = (value: string) => () => Promise.resolve(value);

it('encuentra las teles de la red y pregunta una vez a cada dirección ajena', async () => {
  const { asked, identify, peak } = network({
    '192.168.11.1': 'Sala',
    '192.168.11.254': 'Cuarto',
  });
  expect(
    await findTvs(new AbortController().signal, ip('192.168.11.20'), identify),
  ).toEqual([
    {
      id: '192.168.11.254',
      name: 'Cuarto',
      brandId: 'lg',
      host: '192.168.11.254',
    },
    { id: '192.168.11.1', name: 'Sala', brandId: 'lg', host: '192.168.11.1' },
  ]);
  expect(new Set(asked).size).toBe(253);
  expect(asked).toHaveLength(253);
  expect(asked).not.toContain('192.168.11.20');
  expect(peak()).toBeLessThanOrEqual(20);
});

it('no busca fuera de una red local', async () => {
  for (const value of ['0.0.0.0', '8.8.8.8', '']) {
    const { asked, identify } = network({});
    expect(
      await findTvs(new AbortController().signal, ip(value), identify),
    ).toBeNull();
    expect(asked).toEqual([]);
  }
  const failing = () => Promise.reject(new Error());
  expect(await findTvs(new AbortController().signal, failing)).toBeNull();
});

it('deja de preguntar al salir de la pantalla', async () => {
  const { asked, identify } = network({});
  const request = new AbortController();
  const search = findTvs(request.signal, ip('10.0.0.5'), identify);
  await Promise.resolve();
  await Promise.resolve();
  request.abort();
  await search;
  expect(asked.length).toBeLessThan(253);
});
