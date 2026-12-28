import { fetchWithTimeout } from '@/shared/fetchWithTimeout';
import { TVRemoteError } from '../domain/ports/TVRemotePort';

export async function askTv(
  url: string,
  timeoutMs: number,
  init: RequestInit = { method: 'GET' },
) {
  try {
    return await fetchWithTimeout(url, init, timeoutMs);
  } catch {
    throw new TVRemoteError('unreachable');
  }
}
