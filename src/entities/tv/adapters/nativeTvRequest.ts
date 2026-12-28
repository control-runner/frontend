import { TVRemoteError } from '../domain/ports/TVRemotePort';
import type { TvRequest } from '../domain/ports/TvRequest';
import { tvSocketModule } from './tvSocketModule';

export const nativeTvRequest: TvRequest = async (
  url,
  { method, headers = {}, body = null, pin = null, timeoutMs },
) => {
  if (!tvSocketModule) throw new TVRemoteError('unsupported');
  const reply = await tvSocketModule.request(url, {
    method,
    headers,
    body,
    pin,
    timeoutMs,
  });
  if ('failure' in reply)
    throw reply.failure === 'late'
      ? new TVRemoteError('unreachable', true)
      : new TVRemoteError(reply.failure);
  return reply;
};
