import { TVRemoteError } from '../domain/ports/TVRemotePort';
import type { TvSocket } from '../domain/ports/TvSocket';
import type { RemoteCommand } from '../domain/remoteCommand';
import type { ConnectedTv, TVIdentity } from '../domain/tv';
import { decode, encode, readText, type Field } from './protobuf';
import { REPLY_MS, SocketTvAdapter } from './SocketTvAdapter';

const CODE_MS = 120_000;
const KEYS: Record<RemoteCommand, number> = {
  up: 19,
  down: 20,
  left: 21,
  right: 22,
  ok: 23,
  back: 4,
  home: 3,
  options: 82,
  volumeUp: 24,
  volumeDown: 25,
  mute: 164,
  channelUp: 166,
  channelDown: 167,
  rewind: 89,
  fastForward: 90,
  playPause: 85,
  power: 26,
};
const SHORT_PRESS = 3;

const FEATURES = 1 + 2 + 32 + 64;
const CONFIGURE = 1;
const SET_ACTIVE = 2;
const PING = 8;
const PONG = 9;
const KEY = 10;
const START = 40;

const VERSION = 1;
const STATUS = 2;
const OK = 200;
const PAIRING_REQUEST = 10;
const PAIRING_REQUEST_ACK = 11;
const OPTIONS = 20;
const CONFIGURATION = 30;
const CONFIGURATION_ACK = 31;
const SECRET = 40;
const SECRET_ACK = 41;
const INPUT_ROLE = 1;
const SIX_HEXADECIMAL: Field[] = [
  [1, 3],
  [2, 6],
];

const HIDDEN_MAC = /^(02|00)(:00){5}$/;

export class GoogleTvAdapter extends SocketTvAdapter {
  private socket?: TvSocket;
  private isOn = true;

  async probe(timeoutMs: number): Promise<TVIdentity> {
    const socket = await this.options.openSocket(this.pairingUrl, {
      timeoutMs,
    });
    socket.close();
    const parts = socket.name.split('/');
    const mac = parts.at(-1) ?? '';
    const isUnique = /^\w\w(:\w\w){5}$/.test(mac) && !HIDDEN_MAC.test(mac);
    const name = parts.length > 2 ? parts.at(-2) : '';
    return {
      id: isUnique ? mac : socket.fingerprint,
      name: name?.slice(0, 100) || 'Google TV',
    };
  }

  protected async open(): Promise<ConnectedTv> {
    const { secrets, fresh } = this.options;
    const { id, name } = await this.probe(REPLY_MS);
    const secret = fresh ? null : secrets.load(id);
    if (secret) {
      try {
        return {
          id,
          name: await this.control(name, secret.pin),
          macs: [id],
        };
      } catch (error) {
        if (!(error instanceof TVRemoteError) || error.code !== 'denied')
          throw error;
        this.release();
      }
    }
    await this.pair();
    this.release();
    const identity = { id, name: await this.control(name), macs: [id] };
    secrets.save(id, {
      token: 'vinculada',
      pin: this.socket?.fingerprint ?? '',
    });
    return identity;
  }

  protected press(command: RemoteCommand) {
    this.socket?.send(
      encode([
        [
          KEY,
          [
            [1, KEYS[command]],
            [2, SHORT_PRESS],
          ],
        ],
      ]),
    );
  }

  turnOn(): Promise<void> {
    if (!this.isOn) this.press('power');
    return Promise.resolve();
  }

  private get pairingUrl() {
    return `tls://${this.host}:6467`;
  }

  private async control(name: string, pin?: string) {
    const socket = await this.openSocket(`tls://${this.host}:6466`, pin);
    let model = '';
    socket.listen((message) => {
      const fields = decode(message);
      const configure = fields.get(CONFIGURE);
      if (typeof configure === 'string') {
        const info = decode(String(decode(configure).get(2) ?? ''));
        const vendor = readText(info.get(2));
        model = readText(info.get(1));
        if (!model.toLowerCase().startsWith(vendor.toLowerCase()))
          model = `${vendor} ${model}`;
        socket.send(
          encode([
            [
              CONFIGURE,
              [
                [1, FEATURES],
                [
                  2,
                  [
                    [3, 1],
                    [4, '1'],
                    [5, 'atvremote'],
                    [6, '1.0.0'],
                  ],
                ],
              ],
            ],
          ]),
        );
      }
      const start = fields.get(START);
      if (typeof start === 'string') this.isOn = decode(start).get(1) === 1;
      if (fields.has(SET_ACTIVE))
        socket.send(encode([[SET_ACTIVE, [[1, FEATURES]]]]));
      const ping = fields.get(PING);
      if (typeof ping === 'string')
        socket.send(encode([[PONG, [[1, Number(decode(ping).get(1) ?? 0)]]]]));
    });
    await socket.waitFor(
      (message) => decode(message).has(START) || undefined,
      REPLY_MS,
    );
    this.socket = socket;
    return model.trim().slice(0, 100) || name;
  }

  private async pair() {
    const { onCode } = this.options;
    if (!onCode) throw new TVRemoteError('denied');
    const socket = await this.openSocket(this.pairingUrl);
    const ask = async (field: Field, expected: number) => {
      const reply = socket.waitFor((message) => {
        const fields = decode(message);
        return fields.get(STATUS) !== OK || fields.has(expected)
          ? fields
          : undefined;
      }, REPLY_MS);
      socket.send(encode([[VERSION, 2], [STATUS, OK], field]));
      if ((await reply).get(STATUS) !== OK) throw new TVRemoteError('denied');
    };
    await ask(
      [
        PAIRING_REQUEST,
        [
          [1, 'atvremote'],
          [2, 'Control Runner'],
        ],
      ],
      PAIRING_REQUEST_ACK,
    );
    await ask(
      [
        OPTIONS,
        [
          [1, SIX_HEXADECIMAL],
          [3, INPUT_ROLE],
        ],
      ],
      OPTIONS,
    );
    await ask(
      [
        CONFIGURATION,
        [
          [1, SIX_HEXADECIMAL],
          [2, INPUT_ROLE],
        ],
      ],
      CONFIGURATION_ACK,
    );

    const cancelled = socket.waitFor<never>(() => undefined, CODE_MS);
    cancelled.catch(() => undefined);
    let proof = '';
    for (let wrong = false; !proof; wrong = true) {
      const code = (
        await Promise.race([
          onCode({ wrong, length: 6, letters: true }),
          cancelled,
        ])
      ).toLowerCase();
      const candidate = socket.proof(code);
      if (candidate && candidate.slice(0, 2) === code.slice(0, 2))
        proof = candidate;
    }
    await ask([SECRET, [[1, { hex: proof }]]], SECRET_ACK);
  }
}
