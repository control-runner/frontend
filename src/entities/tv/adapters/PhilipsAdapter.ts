import {
  TVRemoteError,
  type TVRemotePort,
  type TVStatus,
} from '../domain/ports/TVRemotePort';
import type { RemoteCommand } from '../domain/remoteCommand';
import type { TVIdentity } from '../domain/tv';
import { askTv } from './askTv';
import { readJson } from './SocketTvAdapter';

const KEYS: Record<RemoteCommand, string> = {
  up: 'CursorUp',
  down: 'CursorDown',
  left: 'CursorLeft',
  right: 'CursorRight',
  ok: 'Confirm',
  back: 'Back',
  home: 'Home',
  options: 'Options',
  volumeUp: 'VolumeUp',
  volumeDown: 'VolumeDown',
  mute: 'Mute',
  channelUp: 'ChannelStepUp',
  channelDown: 'ChannelStepDown',
  rewind: 'Rewind',
  playPause: 'PlayPause',
  fastForward: 'FastForward',
  power: 'Standby',
};

interface System {
  name: unknown;
  model: unknown;
  serialnumber: unknown;
  api_version: { Major?: unknown };
  featuring: { systemfeatures?: { pairing_type?: unknown } };
}

const text = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';

export class PhilipsAdapter implements TVRemotePort {
  private version = 1;

  constructor(
    private readonly host: string,
    private readonly timeoutMs = 3000,
  ) {}

  async connect(): Promise<TVIdentity> {
    const { status, body } = await this.ask('/system');
    const system = readJson<System>(body);
    if (status !== 200 || !system) throw new TVRemoteError('unexpected');
    if (system.featuring?.systemfeatures?.pairing_type)
      throw new TVRemoteError('protected');
    this.version = Number(system.api_version?.Major) || 1;
    const name = (text(system.name) || text(system.model)).slice(0, 100);
    const id = (text(system.serialnumber) || name).slice(0, 64);
    if (!id) throw new TVRemoteError('unexpected');
    return { id, name: name || 'Philips' };
  }

  async disconnect(): Promise<void> {}

  async sendKey(command: RemoteCommand): Promise<void> {
    const { status } = await this.ask(`/${this.version}/input/key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: KEYS[command] }),
    });
    if (status !== 200) throw new TVRemoteError('unexpected');
  }

  async getStatus(): Promise<TVStatus> {
    try {
      await this.connect();
      return 'on';
    } catch {
      return 'unreachable';
    }
  }

  private async ask(path: string, init?: RequestInit) {
    const reply = await askTv(
      `http://${this.host}:1925${path}`,
      this.timeoutMs,
      init,
    );
    if (reply.status === 401 || reply.status === 403)
      throw new TVRemoteError('protected');
    return reply;
  }
}
