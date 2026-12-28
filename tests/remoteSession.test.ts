import { describe, expect, it, mock } from 'bun:test';
import {
  TVRemoteError,
  type TVRemotePort,
} from '@/entities/tv/domain/ports/TVRemotePort';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';
import type { TVIdentity } from '@/entities/tv/domain/tv';
import type { RemoteState } from '@/features/send-command/remoteSession';
import { errorMessage } from '@/features/send-command/errorMessage';

const impact = mock(async (_style: string) => {});
void mock.module('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  impactAsync: impact,
}));
const { createRemoteSession } =
  await import('@/features/send-command/remoteSession');

const sala = { id: '1', name: 'Sala' };

function setup() {
  const remote = {
    connect: mock(async () => sala),
    sendKey: mock(async (_command: RemoteCommand) => {}),
    disconnect: mock(async () => {}),
    getStatus: async () => 'on',
  } satisfies TVRemotePort;
  const states: RemoteState[] = [];
  const session = createRemoteSession(remote, sala.id, (state) =>
    states.push(state),
  );
  return { session, remote, states };
}

describe('control de la Roku', () => {
  it('suspende las teclas en segundo plano y exige validar la serie al volver', async () => {
    const { session, remote, states } = setup();
    await session.connect();
    session.suspend();
    await session.send('ok');
    remote.connect.mockResolvedValueOnce({ ...sala, id: '2' });
    const resuming = session.connect();
    await session.send('ok');
    await resuming;
    await session.send('ok');
    expect(states.at(-1)?.status).toBe('Otra TV');
    expect(remote.sendKey).not.toHaveBeenCalled();
  });

  it('impide enviar teclas hasta verificar la serie, aunque el nombre coincida', async () => {
    const { session, remote, states } = setup();
    remote.connect.mockResolvedValueOnce({ ...sala, id: '2' });
    const opening = session.connect();
    await session.send('power');
    await opening;
    await session.send('ok');
    expect(states.at(-1)).toMatchObject({
      status: 'Otra TV',
      error: expect.stringContaining('IP'),
    });
    expect(remote.sendKey).not.toHaveBeenCalled();

    await session.connect();
    expect(states.at(-1)).toEqual({ status: 'Conectada' });
    await session.send('ok');
    expect(remote.sendKey).toHaveBeenCalledTimes(1);
  });

  it('entrega las teclas en orden y descarta las que esperaban si una falla', async () => {
    const { session, remote } = setup();
    await session.connect();
    const slow = Promise.withResolvers<undefined>();
    remote.sendKey.mockReturnValueOnce(slow.promise);
    const keys = [session.send('up'), session.send('ok')];
    await Promise.resolve();
    expect(remote.sendKey.mock.calls).toEqual([['up']]);
    slow.resolve(undefined);
    await Promise.all(keys);
    expect(remote.sendKey.mock.calls).toEqual([['up'], ['ok']]);

    remote.sendKey.mockRejectedValueOnce(new TVRemoteError('unreachable'));
    await Promise.all([session.send('up'), session.send('ok')]);
    expect(remote.sendKey).toHaveBeenCalledTimes(3);
    await session.connect();
    await session.send('ok');
    expect(remote.sendKey).toHaveBeenCalledTimes(4);
  });

  it('ignora la identificación anterior si otra conexión ya falló', async () => {
    const { session, remote, states } = setup();
    const pending = Promise.withResolvers<TVIdentity>();
    remote.connect
      .mockReturnValueOnce(pending.promise)
      .mockRejectedValueOnce(new TVRemoteError('unreachable'));
    const opening = session.connect();
    await session.connect();
    pending.resolve(sala);
    await opening;
    await session.send('power');
    expect(states.at(-1)).toMatchObject({
      status: 'Sin conexión',
      error: expect.stringContaining('Wi-Fi'),
    });
    expect(remote.sendKey).not.toHaveBeenCalled();
  });

  it('descarta errores de teclas tras reconectar o cambiar de TV', async () => {
    const { session, remote, states } = setup();
    await session.connect();
    for (const stop of [session.connect, session.close]) {
      const pending = Promise.withResolvers<void>();
      remote.sendKey.mockReturnValueOnce(pending.promise);
      const sending = session.send('power');
      await stop();
      const count = states.length;
      pending.reject(new TVRemoteError('blocked'));
      await sending;
      expect(states).toHaveLength(count);
    }
    await session.send('ok');
    expect(remote.sendKey).toHaveBeenCalledTimes(2);
  });

  it('no publica estado después de cerrar durante connect', async () => {
    const { session, remote, states } = setup();
    const opening = session.connect();
    session.close();
    await opening;
    await session.connect();
    await session.send('ok');
    expect(states).toEqual([{ status: 'Conectando' }]);
    expect(remote.sendKey).not.toHaveBeenCalled();
    expect(remote.disconnect).toHaveBeenCalledTimes(1);
  });

  it('explica el bloqueo de botones y permite reintentar', async () => {
    const { session, remote, states } = setup();
    await session.connect();
    remote.sendKey.mockRejectedValueOnce(new TVRemoteError('blocked'));
    await session.send('home');
    expect(states.at(-1)?.status).toBe('Bloqueada');
    expect(states.at(-1)?.error).toContain(
      'Control por apps móviles → Habilitado',
    );
    expect(states.at(-1)?.error).toContain('Acceso a la red');
    await session.send('home');
    expect(remote.sendKey).toHaveBeenCalledTimes(1);
    await session.connect();
    await session.send('home');
    expect(remote.sendKey).toHaveBeenCalledTimes(2);
  });

  it('evita el doble toque de encendido sin perder pulsaciones de volumen', async () => {
    const { session, remote } = setup();
    await session.connect();
    await Promise.all([session.send('power'), session.send('power')]);
    await session.send('power');
    await Promise.all([session.send('volumeUp'), session.send('volumeUp')]);
    expect(remote.sendKey.mock.calls).toEqual([
      ['power'],
      ['volumeUp'],
      ['volumeUp'],
    ]);
  });

  it('envía la tecla aunque la háptica falle o no termine', async () => {
    const { session, remote } = setup();
    await session.connect();
    impact.mockClear();
    impact
      .mockImplementationOnce(() => {
        throw new Error();
      })
      .mockRejectedValueOnce(new Error())
      .mockReturnValueOnce(new Promise<void>(() => {}));
    await session.send('ok');
    await session.send('back');
    await session.send('mute');
    expect(impact.mock.calls).toEqual([['light'], ['light'], ['light']]);
    expect(remote.sendKey.mock.calls).toEqual([['ok'], ['back'], ['mute']]);
  });

  it('distingue una respuesta inesperada, una IP inválida y un fallo de almacenamiento', () => {
    expect(errorMessage(new TVRemoteError('unexpected'))).toContain(
      'compatible',
    );
    expect(errorMessage(new RangeError())).toContain('IP');
    expect(errorMessage(new Error())).toContain('guardadas');
  });
});
