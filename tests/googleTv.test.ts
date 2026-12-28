import { describe, expect, it, mock } from 'bun:test';
import { GoogleTvAdapter } from '@/entities/tv/adapters/GoogleTvAdapter';
import {
  decode,
  encode,
  readText,
  type Field,
} from '@/entities/tv/adapters/protobuf';
import { TVRemoteError } from '@/entities/tv/domain/ports/TVRemotePort';
import type {
  CodeRequest,
  OpenSocket,
  TvSecret,
  TvSocket,
} from '@/entities/tv/domain/ports/TvSocket';

const HOST = '192.168.1.40';
const MAC = 'A4:CF:12:00:11:22';
const PROOF = `4d${'ab'.repeat(31)}`;
const OUTER: Field[] = [
  [1, 2],
  [2, 200],
];

function googleTv({
  subject = `atvremote/bravia/bravia/BRAVIA 4K/${MAC}`,
  knows = false,
  pairingStatus = 200,
} = {}) {
  const opened: { url: string; pin?: string }[] = [];
  const sent: string[] = [];
  const state = { knows, fingerprint: 'huella', on: true };
  const live: { say: (hex: string) => void; drop: () => void }[] = [];

  const openSocket: OpenSocket = (url, { pin }) => {
    opened.push({ url, pin });
    const control = url.endsWith(':6466');
    if (pin && pin !== state.fingerprint)
      return Promise.reject(new TVRemoteError('untrusted'));
    if (control && !state.knows)
      return Promise.reject(new TVRemoteError('denied'));
    const takers = new Set<(message: string) => void>();
    const failures = new Set<(error: Error) => void>();
    let isOpen = true;
    const say = (hex: string) => {
      for (const take of [...takers]) take(hex);
    };
    const drop = () => {
      isOpen = false;
      for (const fail of failures) fail(new TVRemoteError('unreachable'));
    };
    const pairing = (hex: string) => {
      const fields = decode(hex);
      const reply = (field: Field) =>
        say(encode([[1, 2], [2, pairingStatus], field]));
      if (fields.has(10)) reply([11, []]);
      if (fields.has(20)) reply([20, [[3, 2]]]);
      if (fields.has(30)) reply([31, []]);
      if (fields.has(40)) {
        state.knows = decode(String(fields.get(40))).get(1) === PROOF;
        reply([41, []]);
      }
    };
    const socket: TvSocket = {
      fingerprint: state.fingerprint,
      name: subject,
      get isOpen() {
        return isOpen;
      },
      send(hex) {
        sent.push(hex);
        queueMicrotask(() => {
          if (!control) pairing(hex);
          else if (decode(hex).has(1)) say(encode([[2, []]]));
          else if (decode(hex).has(2))
            say(encode([[40, state.on ? [[1, 1]] : []]]));
        });
      },
      listen: (take) => void takers.add(take),
      proof: (code) => (code === '4d12ef' ? PROOF : code ? '00' : ''),
      waitFor: (pick) =>
        new Promise((resolve, reject) => {
          failures.add(reject);
          takers.add((message) => {
            const value = pick(message);
            if (value !== undefined) resolve(value);
          });
        }),
      close: drop,
    };
    live.push({ say, drop });
    if (control)
      setTimeout(() => {
        const info: Field[] = [
          [1, 'BRAVIA 4K'],
          [2, 'Sony'],
        ];
        say(
          encode([
            [
              1,
              [
                [1, 622],
                [2, info],
              ],
            ],
          ]),
        );
      });
    return Promise.resolve(socket);
  };
  return { openSocket, opened, sent, live, state };
}

function memory(initial: Record<string, TvSecret> = {}) {
  const saved = new Map(Object.entries(initial));
  return {
    saved,
    secrets: {
      load: (id: string) => saved.get(id) ?? null,
      save: (id: string, secret: TvSecret) => void saved.set(id, secret),
      remove: (id: string) => void saved.delete(id),
    },
  };
}
const paired = { [MAC]: { token: 'vinculada', pin: 'huella' } };
const pairingRequests = (sent: string[]) =>
  sent.filter((hex) => decode(hex).has(10) && decode(hex).get(2) === 200);

describe('protobuf', () => {
  it('escribe los mismos bytes que la definición original', () => {
    expect(
      encode([
        [
          10,
          [
            [1, 164],
            [2, 3],
          ],
        ],
      ]),
    ).toBe('520508a4011003');
    expect(encode([[2, 200]])).toBe('10c801');
  });

  it('lee números, textos y bloques, e ignora mensajes dañados', () => {
    const text = encode([
      [1, 'Salón'],
      [5, 4_000_000_000],
    ]);
    expect(readText(decode(text).get(1))).toBe('Salón');
    expect(decode(text).get(5)).toBe(4_000_000_000);
    expect(decode('0d010203040801').get(1)).toBe(1);
    for (const broken of ['0a05aa', '08', '80', '0b', 'zz'])
      expect(decode(broken).size).toBe(0);
  });
});

describe('Google TV', () => {
  it('pide el código, vuelve a pedirlo si está mal, guarda la huella y envía teclas', async () => {
    const tv = googleTv();
    const { saved, secrets } = memory();
    const codes = ['', '99AAAA', '4D12EF'];
    const onCode = mock((_request: CodeRequest) =>
      Promise.resolve(codes.shift() ?? ''),
    );
    const remote = new GoogleTvAdapter(HOST, { ...tv, secrets, onCode });
    expect(await remote.connect()).toEqual({
      id: MAC,
      name: 'Sony BRAVIA 4K',
      macs: [MAC],
    });
    expect(onCode.mock.calls).toEqual(
      [false, true, true].map((wrong) => [{ wrong, length: 6, letters: true }]),
    );
    expect(pairingRequests(tv.sent)).toHaveLength(1);
    expect(saved.get(MAC)).toEqual({ token: 'vinculada', pin: 'huella' });
    expect(JSON.stringify([...saved])).not.toContain(PROOF);

    await remote.sendKey('mute');
    expect(tv.sent.at(-1)).toBe('520508a4011003');
  });

  it('ya vinculada, entra sin código y exige la misma huella', async () => {
    const tv = googleTv({ knows: true });
    const { secrets } = memory(paired);
    const onCode = mock(() => Promise.resolve(''));
    await new GoogleTvAdapter(HOST, { ...tv, secrets, onCode }).connect();
    expect(onCode).not.toHaveBeenCalled();
    expect(tv.opened.at(-1)).toEqual({
      url: `tls://${HOST}:6466`,
      pin: 'huella',
    });

    tv.state.fingerprint = 'otra';
    const impostor = new GoogleTvAdapter(HOST, { ...tv, secrets, onCode });
    await expect(impostor.connect()).rejects.toMatchObject({
      code: 'untrusted',
    });
    expect(onCode).not.toHaveBeenCalled();
  });

  it('si la tele olvidó el teléfono, pide otro código', async () => {
    const tv = googleTv();
    const onCode = mock(() => Promise.resolve('4D12EF'));
    const remote = new GoogleTvAdapter(HOST, {
      ...tv,
      ...memory(paired),
      onCode,
    });
    await remote.connect();
    expect(onCode).toHaveBeenCalledTimes(1);
  });

  it('enciende la tele en reposo y no toca la que ya está encendida', async () => {
    const tv = googleTv({ knows: true });
    const remote = new GoogleTvAdapter(HOST, { ...tv, ...memory(paired) });
    await remote.connect();
    const before = tv.sent.length;
    await remote.turnOn();
    expect(tv.sent).toHaveLength(before);
    tv.live.at(-1)?.say(encode([[40, []]]));
    await remote.turnOn();
    expect(tv.sent.at(-1)).toBe('5204081a1003');
  });

  it('contesta los pings para que la tele no corte', async () => {
    const tv = googleTv({ knows: true });
    const remote = new GoogleTvAdapter(HOST, { ...tv, ...memory(paired) });
    await remote.connect();
    tv.live.at(-1)?.say(encode([[8, [[1, 300]]]]));
    expect(tv.sent.at(-1)).toBe(encode([[9, [[1, 300]]]]));
  });

  it('termina si se cancela en el teléfono, en la tele o si ella lo rechaza', async () => {
    const { saved, secrets } = memory();
    const cancelled = new GoogleTvAdapter(HOST, {
      ...googleTv(),
      secrets,
      onCode: () => Promise.reject(new TVRemoteError('denied')),
    });
    await expect(cancelled.connect()).rejects.toMatchObject({ code: 'denied' });

    const tv = googleTv();
    const closed = new GoogleTvAdapter(HOST, {
      ...tv,
      secrets,
      onCode: () => {
        setTimeout(() => tv.live.at(-1)?.drop());
        return new Promise<string>(() => {});
      },
    });
    await expect(closed.connect()).rejects.toMatchObject({
      code: 'unreachable',
    });

    const rejected = new GoogleTvAdapter(HOST, {
      ...googleTv({ pairingStatus: 400 }),
      secrets,
      onCode: () => Promise.resolve('4D12EF'),
    });
    await expect(rejected.connect()).rejects.toMatchObject({ code: 'denied' });
    expect(saved.size).toBe(0);
  });

  it('se identifica sin mostrar nada en la tele', async () => {
    const probe = (subject: string) => {
      const tv = googleTv({ subject });
      return new GoogleTvAdapter(HOST, { ...tv, ...memory() })
        .probe(50)
        .then((identity) => ({ ...identity, sent: tv.sent.length }));
    };
    expect(await probe(`atvremote/a/a/SHIELD/${MAC}`)).toEqual({
      id: MAC,
      name: 'SHIELD',
      sent: 0,
    });
    expect(await probe(`atvremote/${MAC}`)).toMatchObject({
      id: MAC,
      name: 'Google TV',
    });
    for (const hidden of ['02:00:00:00:00:00', '00:00:00:00:00:00', ''])
      expect(await probe(`atvremote/a/a/TV/${hidden}`)).toMatchObject({
        id: 'huella',
        name: 'TV',
      });
  });
});
