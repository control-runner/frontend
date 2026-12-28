import { TVRemoteError } from '../domain/ports/TVRemotePort';
import type { TvSecret } from '../domain/ports/TvSocket';
import type { RemoteCommand } from '../domain/remoteCommand';
import type { TVIdentity } from '../domain/tv';
import { PinTvAdapter } from './PinTvAdapter';
import { readJson, REPLY_MS } from './SocketTvAdapter';

const PORTS = [7345, 9000];
const SERIAL_PATHS = [
  '/menu_native/dynamic/tv_settings/system/system_information/tv_information/serial_number',
  '/menu_native/dynamic/tv_settings/admin_and_privacy/system_information/tv_information/serial_number',
];
const WRONG_PIN = [
  'PAIRING_DENIED',
  'CHALLENGE_INCORRECT',
  'VALUE_OUT_OF_RANGE',
];
const POWER_ON = [11, 1];
const PLAY = [2, 3];
const PAUSE = [2, 2];
const KEYS: Record<Exclude<RemoteCommand, 'playPause'>, number[]> = {
  up: [3, 8],
  down: [3, 0],
  left: [3, 1],
  right: [3, 7],
  ok: [3, 2],
  back: [4, 0],
  home: [4, 3],
  options: [4, 8],
  volumeUp: [5, 1],
  volumeDown: [5, 0],
  mute: [5, 4],
  channelUp: [8, 1],
  channelDown: [8, 0],
  rewind: [2, 1],
  fastForward: [2, 0],
  power: [11, 2],
};

interface Item {
  VALUE: unknown;
  CHALLENGE_TYPE: number;
  PAIRING_REQ_TOKEN: number;
  AUTH_TOKEN: string;
}
interface Reply {
  STATUS: { RESULT?: string };
  ITEM: Partial<Item>;
  ITEMS: Partial<Item>[];
}
interface DeviceInfo {
  CAST_NAME?: unknown;
  SETTINGS_ROOT?: unknown;
  SYSTEM_INFO?: { SERIAL_NUMBER?: unknown };
}

function upperKeys(_: string, value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key.toUpperCase(), item]),
  );
}

export class VizioAdapter extends PinTvAdapter {
  private port = PORTS[0];
  private playing = true;

  probe(timeoutMs: number): Promise<TVIdentity> {
    return new Promise((resolve, reject) => {
      let left = PORTS.length;
      let failure = new TVRemoteError('unreachable');
      for (const port of PORTS)
        this.identify(port, timeoutMs).then(
          (identity) => {
            this.port = port;
            resolve(identity);
          },
          (error: unknown) => {
            if (error instanceof TVRemoteError && error.code !== 'unreachable')
              failure = error;
            if (!--left) reject(failure);
          },
        );
    });
  }

  protected async check({ token, pin }: TvSecret) {
    const { result } = await this.call('GET', '/state/device/power_mode', {
      token,
      pin,
    });
    if (result !== 'SUCCESS') throw new TVRemoteError('unexpected');
  }

  protected powerOn(secret: TvSecret) {
    return this.pressCode(POWER_ON, secret);
  }

  protected press(command: RemoteCommand, secret: TvSecret) {
    if (command !== 'playPause') return this.pressCode(KEYS[command], secret);
    this.playing = !this.playing;
    return this.pressCode(this.playing ? PLAY : PAUSE, secret);
  }

  private async pressCode([CODESET, CODE]: number[], { token, pin }: TvSecret) {
    const { result } = await this.call('PUT', '/key_command/', {
      token,
      pin,
      body: { KEYLIST: [{ CODESET, CODE, ACTION: 'KEYPRESS' }] },
    });
    if (result !== 'SUCCESS') throw new TVRemoteError('unexpected');
  }

  protected async pair(): Promise<TvSecret> {
    const DEVICE_ID = `controlrunner-${Math.random().toString(36).slice(2)}`;
    const start = await this.call('PUT', '/pairing/start', {
      body: { DEVICE_ID, DEVICE_NAME: 'Control Runner' },
    });
    const { CHALLENGE_TYPE, PAIRING_REQ_TOKEN } = start.item;
    if (start.result !== 'SUCCESS' || PAIRING_REQ_TOKEN === undefined)
      throw new TVRemoteError('denied');
    const pin = start.fingerprint;
    const answer = (path: string, RESPONSE_VALUE: string) =>
      this.call('PUT', path, {
        pin,
        body: { DEVICE_ID, CHALLENGE_TYPE, PAIRING_REQ_TOKEN, RESPONSE_VALUE },
      });

    for (let wrong = false; ; wrong = true) {
      let code: string;
      try {
        code = await this.askPin(wrong);
      } catch (error) {
        await answer('/pairing/cancel', '1111').catch(() => undefined);
        throw error;
      }
      const { result, item } = await answer('/pairing/pair', code);
      if (result === 'SUCCESS' && item.AUTH_TOKEN)
        return { token: String(item.AUTH_TOKEN), pin };
      if (!WRONG_PIN.includes(result)) throw new TVRemoteError('denied');
    }
  }

  private async identify(port: number, timeoutMs: number) {
    const { item } = await this.call('GET', '/state/device/deviceinfo', {
      port,
      timeoutMs,
    });
    const info = (item.VALUE ?? {}) as DeviceInfo;
    if (!item.VALUE || info.SETTINGS_ROOT === 'audio_settings')
      throw new TVRemoteError('unexpected');
    let serial = info.SYSTEM_INFO?.SERIAL_NUMBER;
    for (const path of SERIAL_PATHS)
      serial ||= (
        await this.call('GET', path, { port, timeoutMs }).catch(() => null)
      )?.item.VALUE;
    if (typeof serial !== 'string' || !serial)
      throw new TVRemoteError('unexpected');
    const name = typeof info.CAST_NAME === 'string' ? info.CAST_NAME : '';
    return {
      id: serial.slice(0, 64),
      name: name.trim().slice(0, 100) || 'Vizio',
    };
  }

  private async call(
    method: 'GET' | 'PUT',
    path: string,
    {
      port = this.port,
      timeoutMs = REPLY_MS,
      token,
      pin,
      body,
    }: {
      port?: number;
      timeoutMs?: number;
      token?: string;
      pin?: string;
      body?: object;
    },
  ) {
    const reply = await this.request(
      `https://${this.host}:${port}${path}`,
      {
        method,
        pin,
        headers: {
          'Content-Type': 'application/json',
          ...(token && { AUTH: token }),
        },
        body: body && JSON.stringify(body),
      },
      timeoutMs,
    );
    const json = readJson<Reply>(reply.body, upperKeys);
    const result = String(json?.STATUS?.RESULT ?? '').toUpperCase();
    if (
      token &&
      (reply.status === 401 ||
        reply.status === 403 ||
        result === 'REQUIRES_PAIRING' ||
        result === 'PAIRING_DENIED')
    )
      throw new TVRemoteError('denied');
    if (!json) throw new TVRemoteError('unexpected');
    return {
      result,
      item: json.ITEMS?.[0] ?? json.ITEM ?? {},
      fingerprint: reply.fingerprint,
    };
  }
}
