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

const BUTTONS: Record<Exclude<RemoteCommand, 'playPause' | 'power'>, string> = {
  up: 'UP',
  down: 'DOWN',
  left: 'LEFT',
  right: 'RIGHT',
  ok: 'ENTER',
  back: 'BACK',
  home: 'HOME',
  options: 'MENU',
  volumeUp: 'VOLUMEUP',
  volumeDown: 'VOLUMEDOWN',
  mute: 'MUTE',
  channelUp: 'CHANNELUP',
  channelDown: 'CHANNELDOWN',
  rewind: 'REWIND',
  fastForward: 'FASTFORWARD',
};
const MANIFEST = {
  manifestVersion: 1,
  appVersion: '1.0',
  permissions: [
    'LAUNCH',
    'CONTROL_AUDIO',
    'CONTROL_POWER',
    'CONTROL_INPUT_TV',
    'CONTROL_INPUT_MEDIA_PLAYBACK',
    'CONTROL_MOUSE_AND_KEYBOARD',
    'READ_NETWORK_STATE',
    'READ_TV_CURRENT_TIME',
  ],
};

interface Reply {
  id: string;
  type: string;
  payload: {
    deviceUUID?: string;
    'client-key'?: string;
    pairingType?: string;
    socketPath?: string;
    modelName?: string;
    wifiInfo?: { macAddress?: string };
    wiredInfo?: { macAddress?: string };
  };
}

export class LgAdapter extends SocketTvAdapter {
  private main?: TvSocket;
  private buttons?: TvSocket;
  private playing = true;
  private requests = 0;

  async probe(timeoutMs: number): Promise<TVIdentity> {
    const socket = await this.options.openSocket(this.url, { timeoutMs });
    try {
      return { id: await this.hello(socket, timeoutMs), name: 'LG TV' };
    } finally {
      socket.close();
    }
  }

  protected async open(): Promise<ConnectedTv> {
    const { secrets, fresh } = this.options;
    const main = await this.openSocket(this.url);
    const id = await this.hello(main, REPLY_MS);
    const secret = fresh ? null : secrets.load(id);
    if (secret && secret.pin !== main.fingerprint)
      throw new TVRemoteError('untrusted');

    const token = await this.register(main, secret?.token);
    if (!token) {
      secrets.remove(id);
      throw new TVRemoteError('denied');
    }
    secrets.save(id, { token, pin: main.fingerprint });

    const [info, network] = await Promise.all(
      [
        'system/getSystemInfo',
        'com.webos.service.connectionmanager/getinfo',
      ].map((path) => this.request(main, path).catch(() => undefined)),
    );
    const { socketPath } = await this.request(
      main,
      'com.webos.service.networkinput/getPointerInputSocket',
    );
    if (!socketPath || !this.isOwnSocket(socketPath))
      throw new TVRemoteError('unexpected');
    this.buttons = await this.openSocket(
      socketPath,
      socketPath.startsWith('wss:') ? main.fingerprint : undefined,
    );
    this.main = main;
    return {
      id,
      name: `LG ${info?.modelName ?? 'TV'}`.slice(0, 100),
      macs: [network?.wifiInfo, network?.wiredInfo].flatMap(
        (link) => link?.macAddress ?? [],
      ),
    };
  }

  protected press(command: RemoteCommand) {
    if (command === 'power') {
      this.main?.send(
        JSON.stringify({
          id: 'power',
          type: 'request',
          uri: 'ssap://system/turnOff',
        }),
      );
      return;
    }
    let name: string;
    if (command === 'playPause') {
      this.playing = !this.playing;
      name = this.playing ? 'PLAY' : 'PAUSE';
    } else name = BUTTONS[command];
    this.buttons?.send(`type:button\nname:${name}\n\n`);
  }

  private get url() {
    return `wss://${this.host}:3001`;
  }

  private isOwnSocket(path: string) {
    return /^wss?:\/\/([^/:?#@]+):\d+\//.exec(path)?.[1] === this.host;
  }

  private async hello(socket: TvSocket, timeoutMs: number) {
    const reply = socket.waitFor((message) => {
      const value = readJson<Reply>(message);
      return value?.id === 'hello' ? value : undefined;
    }, timeoutMs);
    socket.send(JSON.stringify({ id: 'hello', type: 'hello', payload: {} }));
    const id = (await reply).payload?.deviceUUID;
    if (typeof id !== 'string' || !id) throw new TVRemoteError('unexpected');
    return id.slice(0, 64);
  }

  private async register(socket: TvSocket, token?: string) {
    const reply = socket.waitFor((message) => {
      const value = readJson<Reply>(message);
      if (value?.id !== 'register') return;
      if (value.payload?.pairingType === 'PROMPT') this.options.onPrompt?.();
      return value.type === 'registered' || value.type === 'error'
        ? value
        : undefined;
    }, PROMPT_MS);
    socket.send(
      JSON.stringify({
        id: 'register',
        type: 'register',
        payload: {
          forcePairing: false,
          pairingType: 'PROMPT',
          manifest: MANIFEST,
          ...(token && { 'client-key': token }),
        },
      }),
    );
    const { type, payload } = await reply;
    return type === 'registered'
      ? (payload?.['client-key'] ?? token)
      : undefined;
  }

  private async request(socket: TvSocket, path: string) {
    const id = `request_${++this.requests}`;
    const reply = socket.waitFor((message) => {
      const value = readJson<Reply>(message);
      return value?.id === id ? value : undefined;
    }, REPLY_MS);
    socket.send(JSON.stringify({ id, type: 'request', uri: `ssap://${path}` }));
    const { type, payload } = await reply;
    if (type === 'error' || !payload) throw new TVRemoteError('unexpected');
    return payload;
  }
}
