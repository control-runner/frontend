import { afterEach, describe, expect, it, mock } from 'bun:test';
import { FireTvAdapter } from '@/entities/tv/adapters/FireTvAdapter';
import { PanasonicAdapter } from '@/entities/tv/adapters/PanasonicAdapter';
import { PhilipsAdapter } from '@/entities/tv/adapters/PhilipsAdapter';
import { VizioAdapter } from '@/entities/tv/adapters/VizioAdapter';
import { TVRemoteError } from '@/entities/tv/domain/ports/TVRemotePort';
import type {
  TvRequest,
  TvRequestOptions,
} from '@/entities/tv/domain/ports/TvRequest';
import type {
  CodeRequest,
  SecretStore,
  TvSecret,
} from '@/entities/tv/domain/ports/TvSocket';

const HOST = '192.168.1.40';
const PIN = '4821';
const paired = { token: 'permiso', pin: 'huella' };
const realFetch = globalThis.fetch;

type Asked = TvRequestOptions & { url: string };
type Answer = { status?: number; body?: unknown };

function secureTv(answer: (asked: Asked) => Answer) {
  const asked: Asked[] = [];
  const state = { fingerprint: 'huella' };
  const request: TvRequest = async (url, options) => {
    if (options.pin && options.pin !== state.fingerprint)
      throw new TVRemoteError('untrusted');
    asked.push({ url, ...options });
    await Promise.resolve();
    const { status = 200, body = {} } = answer({ url, ...options });
    return {
      status,
      body: JSON.stringify(body),
      fingerprint: state.fingerprint,
    };
  };
  return { request, asked, state };
}

function web(answer: (url: string, init: RequestInit) => [number, string]) {
  const asked: (RequestInit & { url: string })[] = [];
  globalThis.fetch = mock((url: string, init: RequestInit) => {
    asked.push({ ...init, url });
    const [status, body] = answer(url, init);
    return status
      ? Promise.resolve(new Response(body, { status }))
      : Promise.reject(new TypeError('sin conexión'));
  }) as unknown as typeof fetch;
  return asked;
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

function typing(...codes: string[]) {
  return mock((_request: CodeRequest) => Promise.resolve(codes.shift() ?? ''));
}
const asksFor = (wrong: boolean): [CodeRequest] => [
  { wrong, length: 4, letters: false },
];

afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('Vizio', () => {
  const info = {
    CAST_NAME: 'Sala',
    SETTINGS_ROOT: 'tv_settings',
    SYSTEM_INFO: { SERIAL_NUMBER: 'LTV123' },
  };
  const ok = { STATUS: { RESULT: 'SUCCESS' } };

  function vizio({ port = 7345, knows = false, device = info as object } = {}) {
    const state = { knows };
    const tv = secureTv(({ url, body, headers }) => {
      const { port: used, pathname } = new URL(url);
      if (Number(used) !== port) throw new TVRemoteError('unreachable');
      if (pathname === '/state/device/deviceinfo')
        return { body: { ...ok, ITEMS: [{ VALUE: device }] } };
      if (pathname.endsWith('/serial_number'))
        return pathname.includes('admin_and_privacy')
          ? { body: { ...ok, ITEMS: [{ VALUE: 'ALTERNO' }] } }
          : { status: 404 };
      if (pathname === '/pairing/start')
        return {
          body: {
            status: { result: 'success' },
            item: { challenge_type: 1, pairing_req_token: 777 },
          },
        };
      if (pathname === '/pairing/cancel') return { body: ok };
      if (pathname === '/pairing/pair') {
        const sent = JSON.parse(body ?? '{}');
        if (sent.RESPONSE_VALUE !== PIN || sent.PAIRING_REQ_TOKEN !== 777)
          return { body: { STATUS: { RESULT: 'PAIRING_DENIED' } } };
        state.knows = true;
        return { body: { ...ok, ITEM: { AUTH_TOKEN: 'permiso' } } };
      }
      return state.knows && headers?.AUTH === 'permiso'
        ? { body: ok }
        : { status: 403, body: { STATUS: { RESULT: 'REQUIRES_PAIRING' } } };
    });
    return { ...tv, paths: () => tv.asked.map(({ url }) => new URL(url)) };
  }

  it('se vincula con el PIN, lo vuelve a pedir si está mal y envía teclas', async () => {
    const tv = vizio();
    const { saved, secrets } = memory();
    const onCode = typing('0000', PIN);
    const remote = new VizioAdapter(HOST, { ...tv, secrets, onCode });
    expect(await remote.connect()).toEqual({ id: 'LTV123', name: 'Sala' });
    expect(onCode.mock.calls).toEqual([asksFor(false), asksFor(true)]);
    expect(saved.get('LTV123')).toEqual(paired);

    for (const command of ['up', 'playPause', 'playPause'] as const)
      await remote.sendKey(command);
    const keys = tv.asked.slice(-3);
    expect(keys.map(({ body }) => JSON.parse(body ?? '').KEYLIST)).toEqual([
      [{ CODESET: 3, CODE: 8, ACTION: 'KEYPRESS' }],
      [{ CODESET: 2, CODE: 2, ACTION: 'KEYPRESS' }],
      [{ CODESET: 2, CODE: 3, ACTION: 'KEYPRESS' }],
    ]);
    expect(keys.every(({ pin }) => pin === 'huella')).toBe(true);

    await remote.turnOn();
    expect(tv.asked.at(-1)?.body).toContain('"CODESET":11,"CODE":1');
  });

  it('ya vinculada, entra sin PIN y no entrega el permiso a otro certificado', async () => {
    const tv = vizio({ knows: true, port: 9000 });
    const onCode = typing();
    const { secrets } = memory({ LTV123: paired });
    await new VizioAdapter(HOST, { ...tv, secrets, onCode }).connect();
    expect(tv.paths().at(-1)?.port).toBe('9000');

    tv.state.fingerprint = 'otra';
    const before = tv.asked.length;
    await expect(
      new VizioAdapter(HOST, { ...tv, secrets, onCode }).connect(),
    ).rejects.toMatchObject({ code: 'untrusted' });
    expect(tv.asked.slice(before).some(({ headers }) => headers?.AUTH)).toBe(
      false,
    );
    expect(onCode).not.toHaveBeenCalled();
  });

  it('si la tele olvidó el teléfono, pide otro PIN; si se cancela, lo quita de la tele', async () => {
    const forgot = vizio();
    const onCode = typing(PIN);
    const store = memory({ LTV123: { ...paired, token: 'viejo' } });
    await new VizioAdapter(HOST, { ...forgot, ...store, onCode }).connect();
    expect(onCode).toHaveBeenCalledTimes(1);
    expect(store.saved.get('LTV123')).toEqual(paired);

    const tv = vizio();
    const { saved, secrets } = memory();
    await expect(
      new VizioAdapter(HOST, {
        ...tv,
        secrets,
        onCode: () => Promise.reject(new TVRemoteError('denied')),
      }).connect(),
    ).rejects.toMatchObject({ code: 'denied' });
    expect(tv.paths().at(-1)?.pathname).toBe('/pairing/cancel');
    expect(saved.size).toBe(0);
  });

  it('se identifica sin permiso y descarta las barras de sonido', async () => {
    const probe = (device: object) =>
      new VizioAdapter(HOST, { ...vizio({ device }), ...memory() }).probe(50);
    expect(await probe({ cast_name: 'Cuarto' })).toEqual({
      id: 'ALTERNO',
      name: 'Cuarto',
    });
    await expect(
      probe({ ...info, SETTINGS_ROOT: 'audio_settings' }),
    ).rejects.toMatchObject({ code: 'unexpected' });
  });
});

describe('Fire TV', () => {
  const description = (model = 'AFTKA') =>
    `<root><device><friendlyName>Tele &amp; cine</friendlyName><manufacturer>Amazon</manufacturer><modelName>${model}</modelName><UDN>uuid:fire-1</UDN></device></root>`;

  function fireTv({ model = 'AFTKA', knows = false, sleepy = 0 } = {}) {
    const state = { closed: sleepy, notReady: 1, knows };
    const starts = web((url, { method }) => {
      if (url.endsWith(':60000/dd.xml')) return [200, description(model)];
      if (method === 'POST') return [201, ''];
      return [200, '<name>FireTVRemote</name>'];
    });
    const tv = secureTv(({ url, body, headers }) => {
      if (state.closed-- > 0) throw new TVRemoteError('unreachable');
      if (headers?.['X-Api-Key'] !== '0987654321') return { status: 400 };
      if (url.endsWith('/pin/display')) return {};
      if (url.endsWith('/pin/verify')) {
        if (JSON.parse(body ?? '{}').pin !== PIN)
          return { body: { description: '' } };
        state.knows = true;
        return {
          body: { description: state.notReady-- > 0 ? 'OK' : 'permiso' },
        };
      }
      if (!state.knows || headers['X-Client-Token'] !== 'permiso')
        return { status: 401 };
      return url.endsWith('volume_up') ? { status: 400 } : {};
    });
    return {
      ...tv,
      live: state,
      started: () => starts.filter(({ method }) => method === 'POST').length,
    };
  }

  it('despierta la tele, se vincula con el PIN y envía teclas sin cuerpo', async () => {
    const tv = fireTv({ sleepy: 1 });
    const { saved, secrets } = memory();
    const onCode = typing('0000', PIN);
    const remote = new FireTvAdapter(HOST, { ...tv, secrets, onCode });
    expect(await remote.connect()).toEqual({
      id: 'fire-1',
      name: 'Tele & cine',
    });
    expect(tv.started()).toBe(1);
    expect(onCode.mock.calls).toEqual([asksFor(false), asksFor(true)]);
    expect(saved.get('fire-1')).toEqual(paired);

    await remote.sendKey('ok');
    expect(tv.asked.at(-1)).toMatchObject({
      url: `https://${HOST}:8080/v1/FireTV?action=select`,
      method: 'POST',
      body: undefined,
      pin: 'huella',
    });
    await remote.sendKey('rewind');
    expect(JSON.parse(tv.asked.at(-1)?.body ?? '').direction).toBe('back');
    await remote.turnOn();
    expect(tv.asked.at(-1)?.url).toEndWith('action=wakeup');
  });

  it('ignora los botones que la tele no tiene', async () => {
    const tv = fireTv({ knows: true });
    const { secrets } = memory({ 'fire-1': paired });
    const remote = new FireTvAdapter(HOST, { ...tv, secrets });
    await remote.connect();
    await remote.sendKey('volumeUp');
    const sent = tv.asked.length;
    await remote.sendKey('channelUp');
    expect(tv.asked).toHaveLength(sent);
  });

  it('si el servicio se apagó, lo despierta y repite la tecla; si tardó, no la repite', async () => {
    const tv = fireTv({ knows: true });
    const { secrets } = memory({ 'fire-1': paired });
    const remote = new FireTvAdapter(HOST, { ...tv, secrets });
    await remote.connect();
    tv.live.closed = 1;
    await remote.sendKey('home');
    expect(tv.started()).toBe(2);
    expect(tv.asked.at(-1)?.url).toEndWith('action=home');

    let presses = 0;
    const slow = new FireTvAdapter(HOST, {
      secrets,
      request: (url, options) => {
        if (options.method === 'GET') return tv.request(url, options);
        presses++;
        return Promise.reject(new TVRemoteError('unreachable', true));
      },
    });
    await slow.connect();
    await expect(slow.sendKey('home')).rejects.toMatchObject({
      code: 'unreachable',
    });
    expect(presses).toBe(1);
  });

  it('pide otro PIN si la tele olvidó el teléfono y descarta los Echo Show', async () => {
    const tv = fireTv();
    const onCode = typing(PIN);
    const store = memory({ 'fire-1': paired });
    await new FireTvAdapter(HOST, { ...tv, ...store, onCode }).connect();
    expect(onCode).toHaveBeenCalledTimes(1);

    const echo = fireTv({ model: 'AEOTA' });
    await expect(
      new FireTvAdapter(HOST, { ...echo, ...store }).probe(50),
    ).rejects.toMatchObject({ code: 'unexpected' });
    expect(echo.started()).toBe(0);
  });

  it('deja de insistir al salir de la pantalla', async () => {
    const tv = fireTv({ sleepy: 1000 });
    const remote = new FireTvAdapter(HOST, { ...tv, ...memory() });
    const connecting = remote.connect();
    setTimeout(() => void remote.disconnect(), 20);
    await expect(connecting).rejects.toMatchObject({ code: 'unreachable' });
    expect(tv.asked.length).toBeLessThan(3);
  });
});

describe('Panasonic', () => {
  const device =
    '<root><device><friendlyName>Viera</friendlyName><manufacturer>Panasonic</manufacturer><UDN>uuid:pana-1</UDN></device></root>';
  const viera = (services = '') =>
    web((url) => [200, url.endsWith('ddd.xml') ? device : services]);

  it('se identifica y envía cada tecla por SOAP', async () => {
    const asked = viera();
    const remote = new PanasonicAdapter(HOST);
    expect(await remote.connect()).toEqual({ id: 'pana-1', name: 'Viera' });
    await remote.sendKey('volumeUp');
    expect(asked.at(-1)).toMatchObject({
      url: `http://${HOST}:55000/nrc/control_0`,
      method: 'POST',
      headers: {
        SOAPAction: '"urn:panasonic-com:service:p00NetworkControl:1#X_SendKey"',
      },
    });
    expect(asked.at(-1)?.body).toContain(
      '<X_KeyEvent>NRC_VOLUP-ONOFF</X_KeyEvent>',
    );
  });

  it('avisa si el modelo exige la clave de su fabricante', async () => {
    viera('<name>X_GetEncryptSessionId</name>');
    await expect(new PanasonicAdapter(HOST).connect()).rejects.toMatchObject({
      code: 'protected',
    });
  });

  it('descarta otros equipos', async () => {
    web(() => [200, device.replace('>Panasonic<', '>Otra<')]);
    await expect(new PanasonicAdapter(HOST).connect()).rejects.toMatchObject({
      code: 'unexpected',
    });
  });
});

describe('Philips', () => {
  const philips = (system: object, key = 200) =>
    web((url) =>
      url.endsWith('/system') ? [200, JSON.stringify(system)] : [key, ''],
    );

  it('usa la versión que declara la tele y envía teclas', async () => {
    const asked = philips({
      name: 'Philips TV',
      serialnumber: 'PH1',
      api_version: { Major: 5 },
    });
    const remote = new PhilipsAdapter(HOST);
    expect(await remote.connect()).toEqual({ id: 'PH1', name: 'Philips TV' });
    await remote.sendKey('ok');
    expect(asked.at(-1)).toMatchObject({
      url: `http://${HOST}:1925/5/input/key`,
      body: '{"key":"Confirm"}',
    });

    const old = philips({ name: '42PFL' });
    const first = new PhilipsAdapter(HOST);
    expect((await first.connect()).id).toBe('42PFL');
    await first.sendKey('power');
    expect(old.at(-1)?.url).toEndWith(':1925/1/input/key');
  });

  it('avisa si el modelo exige la clave de su fabricante', async () => {
    philips({
      name: 'TV',
      featuring: { systemfeatures: { pairing_type: 'digest_auth_pairing' } },
    });
    await expect(new PhilipsAdapter(HOST).connect()).rejects.toMatchObject({
      code: 'protected',
    });

    philips({ name: 'TV' }, 401);
    const remote = new PhilipsAdapter(HOST);
    await remote.connect();
    await expect(remote.sendKey('up')).rejects.toMatchObject({
      code: 'protected',
    });
  });

  it('distingue una tele apagada de otro equipo', async () => {
    web(() => [0, '']);
    await expect(new PhilipsAdapter(HOST).connect()).rejects.toMatchObject({
      code: 'unreachable',
    });
    web(() => [200, '<html>router</html>']);
    await expect(new PhilipsAdapter(HOST).connect()).rejects.toMatchObject({
      code: 'unexpected',
    });
  });
});
