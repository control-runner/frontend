import { TVRemoteError, type TVRemotePort } from '../domain/ports/TVRemotePort';
import type { SocketOptions } from '../domain/ports/TvSocket';
import { BRANDS, type BrandId, type FoundTv } from '../domain/tv';
import { FireTvAdapter } from './FireTvAdapter';
import { GoogleTvAdapter } from './GoogleTvAdapter';
import { LgAdapter } from './LgAdapter';
import { nativeTvRequest } from './nativeTvRequest';
import { openNativeSocket } from './nativeTvSocket';
import { PanasonicAdapter } from './PanasonicAdapter';
import { PhilipsAdapter } from './PhilipsAdapter';
import { RokuHttpAdapter } from './RokuHttpAdapter';
import { SamsungAdapter } from './SamsungAdapter';
import { tvSecrets } from './tvSecrets';
import { VizioAdapter } from './VizioAdapter';

type Options = Pick<SocketOptions, 'onPrompt' | 'onCode' | 'fresh'>;

const nativeOptions = (brandId: BrandId, options: Options = {}) => ({
  ...options,
  openSocket: openNativeSocket,
  request: nativeTvRequest,
  secrets: tvSecrets(brandId),
});

export function createRemote(
  { brandId, host }: Pick<FoundTv, 'brandId' | 'host'>,
  options?: Options,
): TVRemotePort {
  switch (brandId) {
    case 'roku':
      return new RokuHttpAdapter(host);
    case 'samsung':
      return new SamsungAdapter(host, nativeOptions(brandId, options));
    case 'lg':
      return new LgAdapter(host, nativeOptions(brandId, options));
    case 'googletv':
      return new GoogleTvAdapter(host, nativeOptions(brandId, options));
    case 'firetv':
      return new FireTvAdapter(host, nativeOptions(brandId, options));
    case 'vizio':
      return new VizioAdapter(host, nativeOptions(brandId, options));
    case 'panasonic':
      return new PanasonicAdapter(host);
    case 'philips':
      return new PhilipsAdapter(host);
  }
}

const probes: Record<
  BrandId,
  (host: string, timeoutMs: number) => ReturnType<TVRemotePort['connect']>
> = {
  roku: (host, timeoutMs) =>
    new RokuHttpAdapter(host, undefined, timeoutMs).connect(),
  samsung: (host, timeoutMs) =>
    new SamsungAdapter(host, nativeOptions('samsung')).probe(timeoutMs),
  lg: (host, timeoutMs) =>
    new LgAdapter(host, nativeOptions('lg')).probe(timeoutMs),
  googletv: (host, timeoutMs) =>
    new GoogleTvAdapter(host, nativeOptions('googletv')).probe(timeoutMs),
  firetv: (host, timeoutMs) =>
    new FireTvAdapter(host, nativeOptions('firetv')).probe(timeoutMs),
  vizio: (host, timeoutMs) =>
    new VizioAdapter(host, nativeOptions('vizio')).probe(timeoutMs),
  panasonic: (host, timeoutMs) =>
    new PanasonicAdapter(host, timeoutMs).connect(),
  philips: (host, timeoutMs) => new PhilipsAdapter(host, timeoutMs).connect(),
};

const USEFUL: TVRemoteError['code'][] = [
  'unreachable',
  'unexpected',
  'blocked',
  'protected',
];

export async function identifyTv(
  host: string,
  timeoutMs = 3000,
  ask = probes,
): Promise<FoundTv> {
  const brandIds = Object.keys(BRANDS) as BrandId[];
  const replies = await Promise.all(
    brandIds.map((brandId) =>
      ask[brandId](host, timeoutMs).then(
        (identity) => ({ ...identity, brandId, host }),
        (error: unknown) => error,
      ),
    ),
  );
  let failure = new TVRemoteError('unreachable');
  for (const reply of replies) {
    if (!(reply instanceof Error)) return reply as FoundTv;
    if (
      reply instanceof TVRemoteError &&
      USEFUL.indexOf(reply.code) > USEFUL.indexOf(failure.code)
    )
      failure = reply;
  }
  throw failure;
}
