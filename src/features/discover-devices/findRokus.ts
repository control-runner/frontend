import { getIpAddressAsync } from 'expo-network';
import { RokuHttpAdapter } from '@/entities/tv/adapters/RokuHttpAdapter';
import type { TVRemotePort } from '@/entities/tv/domain/ports/TVRemotePort';
import type { TVIdentity } from '@/entities/tv/domain/tv';
import { isPrivateIPv4 } from '@/shared/isPrivateIPv4';

export type FoundTv = TVIdentity & { host: string };

const PARALLEL = 48;
const TIMEOUT_MS = 1200;

/**
 * Pregunta a cada dirección de la red del teléfono si es una Roku.
 * Devuelve `null` si el teléfono no está en una red local.
 */
export async function findRokus(
  signal: AbortSignal,
  getIp: () => Promise<string> = getIpAddressAsync,
  createRemote: (host: string) => Pick<TVRemotePort, 'connect'> = (host) =>
    new RokuHttpAdapter(host, undefined, TIMEOUT_MS),
): Promise<FoundTv[] | null> {
  const ip = await getIp().catch(() => '');
  if (!isPrivateIPv4(ip)) return null;
  const network = ip.slice(0, ip.lastIndexOf('.') + 1);
  const found: FoundTv[] = [];
  let next = 1;

  async function search() {
    while (next < 255 && !signal.aborted) {
      const host = network + String(next++);
      if (host === ip) continue;
      try {
        found.push({ ...(await createRemote(host).connect()), host });
      } catch {}
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, search));
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
