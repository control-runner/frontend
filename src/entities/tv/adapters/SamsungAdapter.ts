import { fetchWithTimeout } from '@/shared/fetchWithTimeout';
import { TVRemoteError } from '../domain/ports/TVRemotePort';
import type { TvSocket } from '../domain/ports/TvSocket';
import type { RemoteCommand } from '../domain/remoteCommand';
import type { ConnectedTv, TVIdentity } from '../domain/tv';
import {
  PROMPT_MS,
  readJson,
  REPLY_MS,
  SocketTvAdapter,
} from './SocketTvAdapter';

const APP_NAME = encodeURIComponent('Q29udHJvbCBSdW5uZXI=');
const PROMPT_DELAY_MS = 1500;
const KEYS: Record<Exclude<RemoteCommand, 'playPause'>, string> = {
  up: 'KEY_UP',
  down: 'KEY_DOWN',
  left: 'KEY_LEFT',
  right: 'KEY_RIGHT',
  ok: 'KEY_ENTER',
  back: 'KEY_RETURN',
  home: 'KEY_HOME',
  options: 'KEY_TOOLS',
  volumeUp: 'KEY_VOLUP',
  volumeDown: 'KEY_VOLDOWN',
  mute: 'KEY_MUTE',
  channelUp: 'KEY_CHUP',
  channelDown: 'KEY_CHDOWN',
  rewind: 'KEY_REWIND',
  fastForward: 'KEY_FF',
  power: 'KEY_POWER',
};

interface Info {
  device: {
    id?: string;
    name?: string;
    TokenAuthSupport?: string;
    PowerState?: string;
    wifiMac?: string;
  };
}
interface Event {
  event: string;
  data: { token?: string | number };
}

export class SamsungAdapter extends SocketTvAdapter {
  private socket?: TvSocket;
  private playing = true;

  async probe(timeoutMs: number): Promise<TVIdentity> {
    const { id, name } = await this.info(timeoutMs);
    return { id, name };
  }

  async turnOn(): Promise<void> {
    const { standby } = await this.info(REPLY_MS);
    if (standby) this.press('power');
  }

  protected async open(): Promise<ConnectedTv> {
    const { secrets, fresh, onPrompt } = this.options;
    const { id, name, usesToken, macs } = await this.info(REPLY_MS);
    const secret = fresh ? null : secrets.load(id);
    const origin = usesToken
      ? `wss://${this.host}:8002`
      : `ws://${this.host}:8001`;
    const token = secret?.token
      ? `&token=${encodeURIComponent(secret.token)}`
      : '';
    const socket = await this.openSocket(
      `${origin}/api/v2/channels/samsung.remote.control?name=${APP_NAME}${token}`,
      usesToken ? secret?.pin : undefined,
    );

    const prompt = setTimeout(() => onPrompt?.(), PROMPT_DELAY_MS);
    try {
      const { event, data } = await socket.waitFor((message) => {
        const reply = readJson<Event>(message);
        return reply?.event === 'ms.channel.connect' ||
          reply?.event === 'ms.channel.unauthorized' ||
          reply?.event === 'ms.channel.timeOut'
          ? reply
          : undefined;
      }, PROMPT_MS);
      if (event !== 'ms.channel.connect') {
        secrets.remove(id);
        throw new TVRemoteError('denied');
      }
      const granted = data?.token ? String(data.token) : secret?.token;
      if (usesToken && granted)
        secrets.save(id, { token: granted, pin: socket.fingerprint });
    } finally {
      clearTimeout(prompt);
    }
    this.socket = socket;
    return { id, name, macs };
  }

  protected press(command: RemoteCommand) {
    let key: string;
    if (command === 'playPause') {
      this.playing = !this.playing;
      key = this.playing ? 'KEY_PLAY' : 'KEY_PAUSE';
    } else key = KEYS[command];
    this.socket?.send(
      JSON.stringify({
        method: 'ms.remote.control',
        params: {
          Cmd: 'Click',
          DataOfCmd: key,
          Option: 'false',
          TypeOfRemote: 'SendRemoteKey',
        },
      }),
    );
  }

  private async info(timeoutMs: number) {
    let reply: { status: number; body: string };
    try {
      reply = await fetchWithTimeout(
        `http://${this.host}:8001/api/v2/`,
        { method: 'GET' },
        timeoutMs,
      );
    } catch {
      throw new TVRemoteError('unreachable');
    }
    const device = readJson<Info>(reply.body)?.device;
    if (reply.status !== 200 || typeof device?.id !== 'string' || !device.id)
      throw new TVRemoteError('unexpected');
    const name = String(device.name ?? '')
      .replace(/^\[TV\]\s*/, '')
      .replace(/&quot;/g, '"')
      .trim();
    return {
      id: device.id.slice(0, 64),
      name: name.slice(0, 100) || 'Samsung',
      standby: device.PowerState === 'standby',
      macs: [String(device.wifiMac ?? '')],
      usesToken: device.TokenAuthSupport === 'true',
    };
  }
}
