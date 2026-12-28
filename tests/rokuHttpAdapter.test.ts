import { afterEach, describe, expect, it } from 'bun:test';
import { RokuHttpAdapter } from '@/entities/tv/adapters/RokuHttpAdapter';

const DEVICE_INFO = `<?xml version="1.0" encoding="UTF-8" ?>
<device-info>
  <device-id>S00000000000</device-id>
  <serial-number>YN00H5555555</serial-number>
  <friendly-device-name>58&quot; Onn Roku TV</friendly-device-name>
  <user-device-name>Sala &amp; Cocina &#241;</user-device-name>
  <wifi-mac>aa:bb:cc:dd:ee:01</wifi-mac>
  <ethernet-mac>aa:bb:cc:dd:ee:02</ethernet-mac>
  <power-mode>PowerOn</power-mode>
</device-info>`;

let server: ReturnType<typeof Bun.serve> | undefined;

function fakeRoku(respond: (path: string) => Response | Promise<Response>) {
  const requests: string[] = [];
  server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch(request) {
      const { pathname } = new URL(request.url);
      requests.push(`${request.method} ${pathname}`);
      return respond(pathname);
    },
  });
  return {
    remote: new RokuHttpAdapter('127.0.0.1', server.port, 200),
    requests,
  };
}

afterEach(async () => {
  await server?.stop(true);
  server = undefined;
});

describe('RokuHttpAdapter', () => {
  it('connect devuelve el número de serie y el nombre decodificado', async () => {
    const { remote, requests } = fakeRoku(() => new Response(DEVICE_INFO));

    expect(await remote.connect()).toEqual({
      id: 'YN00H5555555',
      name: 'Sala & Cocina ñ',
      macs: ['aa:bb:cc:dd:ee:01', 'aa:bb:cc:dd:ee:02'],
    });
    expect(requests).toEqual(['GET /query/device-info']);
  });

  it('connect usa el nombre de fábrica si el usuario no puso uno', async () => {
    const { remote } = fakeRoku(
      () =>
        new Response(
          DEVICE_INFO.replace(/<user-device-name>.*</, '<user-device-name><'),
        ),
    );
    expect((await remote.connect()).name).toBe('58" Onn Roku TV');
  });

  it('connect rechaza un equipo que no es Roku', async () => {
    const { remote } = fakeRoku(() => new Response('<html>router</html>'));
    await expect(remote.connect()).rejects.toMatchObject({
      code: 'unexpected',
    });
  });

  it('sendKey envía cada botón con POST y su tecla ECP', async () => {
    const { remote, requests } = fakeRoku(() => new Response());

    await remote.sendKey('ok');
    await remote.sendKey('volumeUp');
    await remote.sendKey('playPause');
    await remote.turnOn();

    expect(requests).toEqual([
      'POST /keypress/Select',
      'POST /keypress/VolumeUp',
      'POST /keypress/Play',
      'POST /keypress/PowerOn',
    ]);
  });

  it('distingue una TV conectada que bloquea los botones', async () => {
    const { remote } = fakeRoku((path) =>
      path === '/query/device-info'
        ? new Response(DEVICE_INFO)
        : new Response('ECP command not allowed in Limited mode.', {
            status: 403,
          }),
    );

    expect(await remote.getStatus()).toBe('on');
    await expect(remote.sendKey('up')).rejects.toMatchObject({
      code: 'blocked',
    });
  });

  it('getStatus informa reposo', async () => {
    const { remote } = fakeRoku(
      () => new Response(DEVICE_INFO.replace('PowerOn', 'Ready')),
    );
    expect(await remote.getStatus()).toBe('standby');
  });

  it('corta la espera si la TV no contesta', async () => {
    const { remote } = fakeRoku(() => new Promise<Response>(() => {}));

    expect(await remote.getStatus()).toBe('unreachable');
    await expect(remote.sendKey('up')).rejects.toMatchObject({
      code: 'unreachable',
    });
  });
});
