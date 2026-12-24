import { fetchWithTimeout } from '@/shared/fetchWithTimeout';
import {
  TVRemoteError,
  type TVRemotePort,
  type TVStatus,
} from '../domain/ports/TVRemotePort';
import type { RemoteCommand } from '../domain/remoteCommand';
import type { TVIdentity } from '../domain/tv';

const ROKU_KEYS: Record<RemoteCommand, string> = {
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  ok: 'Select',
  back: 'Back',
  home: 'Home',
  options: 'Info',
  volumeUp: 'VolumeUp',
  volumeDown: 'VolumeDown',
  mute: 'VolumeMute',
  channelUp: 'ChannelUp',
  channelDown: 'ChannelDown',
  rewind: 'Rev',
  playPause: 'Play',
  fastForward: 'Fwd',
  power: 'Power',
};

const XML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/** Lee una etiqueta simple de device-info, que es XML plano sin anidar. */
function readTag(xml: string, tag: string): string | undefined {
  const value = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1]?.trim();
  return (
    value
      ?.replace(/&#(\d{1,6});/g, (_, code: string) =>
        String.fromCodePoint(Number(code)),
      )
      .replace(
        /&(amp|lt|gt|quot|apos);/g,
        (_, name: string) => XML_ENTITIES[name],
      ) || undefined
  );
}

/** Roku External Control Protocol (ECP): HTTP sin sesión ni token. */
export class RokuHttpAdapter implements TVRemotePort {
  constructor(
    private readonly host: string,
    private readonly port = 8060,
    private readonly timeoutMs = 3000,
  ) {}

  async connect(): Promise<TVIdentity> {
    const info = await this.request('GET', '/query/device-info');
    const id = readTag(info, 'serial-number') ?? readTag(info, 'device-id');
    if (!id) throw new TVRemoteError('unexpected');

    const name =
      readTag(info, 'user-device-name') ??
      readTag(info, 'friendly-device-name') ??
      'Roku';
    return { id, name };
  }

  async disconnect(): Promise<void> {}

  async sendKey(command: RemoteCommand): Promise<void> {
    await this.request('POST', `/keypress/${ROKU_KEYS[command]}`);
  }

  async getStatus(): Promise<TVStatus> {
    try {
      const info = await this.request('GET', '/query/device-info');
      return readTag(info, 'power-mode') === 'PowerOn' ? 'on' : 'standby';
    } catch (error) {
      if (error instanceof TVRemoteError && error.code === 'unreachable') {
        return 'unreachable';
      }
      throw error;
    }
  }

  private async request(method: 'GET' | 'POST', path: string): Promise<string> {
    let status: number;
    let body: string;
    try {
      ({ status, body } = await fetchWithTimeout(
        `http://${this.host}:${this.port}${path}`,
        method === 'POST' ? { method, body: '' } : { method },
        this.timeoutMs,
      ));
    } catch {
      throw new TVRemoteError('unreachable');
    }
    if (status === 401 || status === 403) throw new TVRemoteError('blocked');
    if (status < 200 || status > 299) throw new TVRemoteError('unexpected');
    return body;
  }
}
