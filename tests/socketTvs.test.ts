import { afterEach, describe, expect, it, mock } from 'bun:test';
import { TVRemoteError } from '@/entities/tv/domain/ports/TVRemotePort';
import type {
  OpenSocket,
  SecretStore,
  TvSecret,
  TvSocket,
} from '@/entities/tv/domain/ports/TvSocket';
import { LgAdapter } from '@/entities/tv/adapters/LgAdapter';
import { SamsungAdapter } from '@/entities/tv/adapters/SamsungAdapter';

type Reply = (text: string, say: (value: unknown) => void) => void;
const HOST = '192.168.1.30';
const MAC = 'aa:bb:cc:dd:ee:ff';
const realFetch = globalThis.fetch;

function network(reply: Reply, greet?: (url: string) => unknown) {
  const opened: { url: string; pin?: string }[] = [];
  const sent: string[] = [];
  const live: { drop: () => void }[] = [];
  const state = { fingerprint: 'huella' };
  const openSocket: OpenSocket = (url, { pin }) => {
    opened.push({ url, pin });
    if (pin && pin !== state.fingerprint)
      return Promise.reject(new TVRemoteError('untrusted'));
    const waiting = new Set<(message: string) => void>();
    let isOpen = true;
    const say = (value: unknown) => {
      for (const take of [...waiting]) take(JSON.stringify(value));
    };
    const socket: TvSocket = {
      fingerprint: state.fingerprint,
      name: '',
      listen: () => {},
      proof: () => '',
      get isOpen() {
        return isOpen;
      },
      send(text) {
        sent.push(text);
        queueMicrotask(() => {
          reply(text, say);
        });
      },
      waitFor: (pick) =>
        new Promise((resolve) => {
          waiting.add((message) => {
            const value = pick(message);
            if (value !== undefined) resolve(value);
          });
          const hello = greet?.(url);
          if (hello) queueMicrotask(() => say(hello));
        }),
      close() {
        isOpen = false;
      },
    };
    live.push({ drop: () => (isOpen = false) });
    return Promise.resolve(socket);
  };
  return { openSocket, opened, sent, live, state };
}

function memory(initial: Record<string, TvSecret> = {}) {
  const saved = new Map(Object.entries(initial));
  const secrets: SecretStore = {
    load: (id) => saved.get(id) ?? null,
    save: (id, secret) => void saved.set(id, secret),
    remove: (id) => void saved.delete(id),
  };
  return { saved, secrets };
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('Samsung', () => {
  const samsungInfo = (device: object | null, status = 200) => {
    globalThis.fetch = mock(() =>
      Promise.resolve(new Response(JSON.stringify({ device }), { status })),
    ) as unknown as typeof fetch;
  };
  const q80 = {
    id: 'uuid:abc',
    name: '[TV] Samsung 55&quot;',
    TokenAuthSupport: 'true',
    wifiMac: MAC,
  };
  const accept = () => ({ event: 'ms.channel.connect', data: { token: 123 } });

  it('se empareja por TLS, guarda el permiso con la huella y envía teclas', async () => {
    samsungInfo(q80);
    const tv = network(() => {}, accept);
    const { saved, secrets } = memory();
    const remote = new SamsungAdapter(HOST, { ...tv, secrets });
    expect(await remote.connect()).toEqual({
      id: 'uuid:abc',
      name: 'Samsung 55"',
      macs: [MAC],
    });
    expect(tv.opened[0].url).toStartWith(`wss://${HOST}:8002/`);
    expect(tv.opened[0].url).not.toContain('token');
    expect(saved.get('uuid:abc')).toEqual({ token: '123', pin: 'huella' });

    await remote.sendKey('volumeUp');
    await remote.sendKey('playPause');
    await remote.sendKey('playPause');
    expect(tv.sent.map((text) => JSON.parse(text).params.DataOfCmd)).toEqual([
      'KEY_VOLUP',
      'KEY_PAUSE',
      'KEY_PLAY',
    ]);
  });

  it('no manda el permiso a un equipo con otro certificado', async () => {
    samsungInfo(q80);
    const tv = network(() => {}, accept);
    tv.state.fingerprint = 'otra';
    const { saved, secrets } = memory({
      'uuid:abc': { token: '9', pin: 'huella' },
    });
    const remote = new SamsungAdapter(HOST, { ...tv, secrets });
    await expect(remote.connect()).rejects.toMatchObject({ code: 'untrusted' });
    expect(saved.get('uuid:abc')?.token).toBe('9');

    const again = new SamsungAdapter(HOST, { ...tv, secrets, fresh: true });
    await again.connect();
    expect(tv.opened[1].url).not.toContain('token');
    expect(saved.get('uuid:abc')?.pin).toBe('otra');
  });

  it('si la persona rechaza el aviso lo dice y olvida el permiso', async () => {
    samsungInfo(q80);
    const tv = network(
      () => {},
      () => ({ event: 'ms.channel.unauthorized' }),
    );
    const { saved, secrets } = memory({
      'uuid:abc': { token: '9', pin: 'huella' },
    });
    const remote = new SamsungAdapter(HOST, { ...tv, secrets });
    await expect(remote.connect()).rejects.toMatchObject({ code: 'denied' });
    expect(tv.opened[0].url).toContain('token=9');
    expect(saved.size).toBe(0);
  });

  it('usa la conexión sin permiso en modelos antiguos', async () => {
    samsungInfo({ ...q80, TokenAuthSupport: 'false' });
    const tv = network(
      () => {},
      () => ({ event: 'ms.channel.connect' }),
    );
    const remote = new SamsungAdapter(HOST, { ...tv, ...memory() });
    await remote.connect();
    expect(tv.opened[0].url).toStartWith(`ws://${HOST}:8001/`);
  });

  it('reconecta al enviar si la conexión se cayó y nada tras cerrar', async () => {
    samsungInfo(q80);
    const tv = network(() => {}, accept);
    const remote = new SamsungAdapter(HOST, { ...tv, ...memory() });
    await remote.connect();
    tv.live[0].drop();
    await Promise.all([remote.sendKey('up'), remote.sendKey('down')]);
    expect(tv.opened).toHaveLength(2);
    expect(tv.sent).toHaveLength(2);
    await remote.disconnect();
    await expect(remote.sendKey('up')).rejects.toMatchObject({
      code: 'unreachable',
    });
    expect(tv.sent).toHaveLength(2);
  });

  it('enciende la tele en reposo y no toca la que ya está encendida', async () => {
    samsungInfo({ ...q80, PowerState: 'on' });
    const tv = network(() => {}, accept);
    const remote = new SamsungAdapter(HOST, { ...tv, ...memory() });
    await remote.connect();
    await remote.turnOn();
    expect(tv.sent).toEqual([]);
    samsungInfo({ ...q80, PowerState: 'standby' });
    await remote.turnOn();
    expect(tv.sent.join()).toContain('KEY_POWER');
  });

  it('distingue otro equipo de una tele apagada', async () => {
    const remote = new SamsungAdapter(HOST, {
      ...network(() => {}),
      ...memory(),
    });
    samsungInfo(null);
    await expect(remote.probe(50)).rejects.toMatchObject({
      code: 'unexpected',
    });
    globalThis.fetch = mock(() =>
      Promise.reject(new TypeError()),
    ) as unknown as typeof fetch;
    await expect(remote.probe(50)).rejects.toMatchObject({
      code: 'unreachable',
    });
  });
});

describe('LG', () => {
  const webos =
    ({
      accepts = true,
      socketPath = `wss://${HOST}:3001/resources/botones`,
    } = {}): Reply =>
    (text, say) => {
      if (!text.startsWith('{')) return;
      const { id, uri } = JSON.parse(text) as { id: string; uri?: string };
      if (id === 'hello')
        say({ id, type: 'hello', payload: { deviceUUID: 'c3' } });
      if (id === 'register') {
        say({ id, type: 'response', payload: { pairingType: 'PROMPT' } });
        say(
          accepts
            ? { id, type: 'registered', payload: { 'client-key': 'llave' } }
            : { id, type: 'error', error: '403 rejected' },
        );
      }
      if (uri?.endsWith('getSystemInfo'))
        say({ id, type: 'response', payload: { modelName: 'OLED42C3' } });
      if (uri?.endsWith('connectionmanager/getinfo'))
        say({
          id,
          type: 'response',
          payload: { wifiInfo: { macAddress: MAC }, wiredInfo: {} },
        });
      if (uri?.endsWith('getPointerInputSocket'))
        say({ id, type: 'response', payload: { socketPath } });
    };

  it('pide permiso sin certificado ajeno, guarda la llave y pulsa botones', async () => {
    const tv = network(webos());
    const { saved, secrets } = memory();
    const onPrompt = mock(() => {});
    const remote = new LgAdapter(HOST, { ...tv, secrets, onPrompt });
    expect(await remote.connect()).toEqual({
      id: 'c3',
      name: 'LG OLED42C3',
      macs: [MAC],
    });
    expect(onPrompt).toHaveBeenCalledTimes(1);
    expect(tv.sent.join()).not.toContain('signatures');
    expect(saved.get('c3')).toEqual({ token: 'llave', pin: 'huella' });
    expect(tv.opened[1].pin).toBe('huella');

    await remote.sendKey('ok');
    expect(tv.sent.at(-1)).toBe('type:button\nname:ENTER\n\n');
    await remote.sendKey('power');
    expect(tv.sent.at(-1)).toContain('ssap://system/turnOff');
  });

  it('no revela la llave si cambió el certificado', async () => {
    const tv = network(webos());
    const { secrets } = memory({ c3: { token: 'secreta', pin: 'anterior' } });
    const remote = new LgAdapter(HOST, { ...tv, secrets });
    await expect(remote.connect()).rejects.toMatchObject({ code: 'untrusted' });
    expect(tv.sent.join()).not.toContain('secreta');
  });

  it('informa el rechazo y no abre sockets hacia otro equipo', async () => {
    const denied = new LgAdapter(HOST, {
      ...network(webos({ accepts: false })),
      ...memory(),
    });
    await expect(denied.connect()).rejects.toMatchObject({ code: 'denied' });

    for (const socketPath of [
      'wss://evil.example:3001/x',
      `wss://${HOST}@evil.example:3001/x`,
      `wss://${HOST}.evil.example:3001/x`,
    ]) {
      const tv = network(webos({ socketPath }));
      const remote = new LgAdapter(HOST, { ...tv, ...memory() });
      await expect(remote.connect()).rejects.toMatchObject({
        code: 'unexpected',
      });
      expect(tv.opened).toHaveLength(1);
    }
  });

  it('se identifica sin mostrar avisos en la tele', async () => {
    const tv = network(webos());
    const remote = new LgAdapter(HOST, { ...tv, ...memory() });
    expect(await remote.probe(50)).toEqual({ id: 'c3', name: 'LG TV' });
    expect(tv.sent).toHaveLength(1);
  });
});
