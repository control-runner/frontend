import { getIpAddressAsync } from 'expo-network';
import { identifyTv } from '@/entities/tv/adapters/tvRemotes';
import type { FoundTv } from '@/entities/tv/domain/tv';
import { isPrivateIPv4 } from '@/shared/isPrivateIPv4';

const PARALLEL = 20;
const TIMEOUT_MS = 1500;

export async function findTvs(
  signal: AbortSignal,
  getIp: () => Promise<string> = getIpAddressAsync,
  identify: (host: string) => Promise<FoundTv> = (host) =>
    identifyTv(host, TIMEOUT_MS),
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
        found.push(await identify(host));
      } catch {}
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, search));
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
