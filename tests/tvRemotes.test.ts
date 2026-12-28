import { expect, it, mock } from 'bun:test';
import { TVRemoteError } from '@/entities/tv/domain/ports/TVRemotePort';

void mock.module('expo-secure-store', () => ({}));
void mock.module('expo', () => ({ requireOptionalNativeModule: () => null }));
const { identifyTv } = await import('@/entities/tv/adapters/tvRemotes');

const fails = (code: TVRemoteError['code']) => () =>
  Promise.reject(new TVRemoteError(code));

const others = {
  firetv: fails('unreachable'),
  vizio: fails('unreachable'),
  panasonic: fails('unreachable'),
  philips: fails('unreachable'),
};

it('reconoce la marca que contesta', async () => {
  const ask = {
    roku: fails('unreachable'),
    samsung: () => Promise.resolve({ id: 'q80', name: 'Samsung' }),
    lg: fails('unsupported'),
    googletv: fails('unreachable'),
    ...others,
  };
  expect(await identifyTv('192.168.1.30', 50, ask)).toEqual({
    id: 'q80',
    name: 'Samsung',
    brandId: 'samsung',
    host: '192.168.1.30',
  });
});

it('si ninguna contesta bien, da el motivo más útil', async () => {
  const silent = {
    roku: fails('unreachable'),
    samsung: fails('unreachable'),
    lg: fails('unsupported'),
    googletv: fails('unsupported'),
    ...others,
  };
  await expect(identifyTv('192.168.1.30', 50, silent)).rejects.toMatchObject({
    code: 'unreachable',
  });
  await expect(
    identifyTv('192.168.1.30', 50, { ...silent, roku: fails('blocked') }),
  ).rejects.toMatchObject({ code: 'blocked' });
  await expect(
    identifyTv('192.168.1.30', 50, {
      ...silent,
      vizio: fails('unexpected'),
      panasonic: fails('protected'),
      philips: fails('unexpected'),
    }),
  ).rejects.toMatchObject({ code: 'protected' });
});
