import {
  TVRemoteError,
  type TVRemotePort,
} from '@/entities/tv/domain/ports/TVRemotePort';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';
import { t } from '@/shared/i18n';
import { errorMessage } from './errorMessage';
import { sendCommand } from './sendCommand';

export type RemoteState = {
  status: 'Conectando' | 'Conectada' | 'Sin conexión' | 'Bloqueada' | 'Otra TV';
  error?: string;
};

export function createRemoteSession(
  remote: TVRemotePort,
  id: string,
  update: (state: RemoteState) => void,
) {
  let attempt = 0;
  let closed = false;
  let ready = false;
  let powerReadyAt = 0;
  let last = Promise.resolve();

  function fail(current: number, error: unknown) {
    if (current !== attempt) return;
    ready = false;
    attempt++;
    const failure =
      error instanceof TVRemoteError ? error : new TVRemoteError('unexpected');
    update({
      status: failure.code === 'blocked' ? 'Bloqueada' : 'Sin conexión',
      error: errorMessage(failure),
    });
  }

  async function connect() {
    if (closed) return;
    const current = ++attempt;
    powerReadyAt = 0;
    last = Promise.resolve();
    ready = false;
    update({ status: 'Conectando' });
    try {
      const identity = await remote.connect();
      if (current !== attempt) return;
      if (identity.id !== id) {
        update({
          status: 'Otra TV',
          error: t(
            'Esta IP pertenece a otra TV. Vuelve a agregar la tuya con su IP actual.',
          ),
        });
        return;
      }
      ready = true;
      update({ status: 'Conectada' });
    } catch (error) {
      fail(current, error);
    }
  }

  async function send(command: RemoteCommand) {
    if (!ready) return;
    const current = attempt;
    if (command === 'power') {
      if (performance.now() < powerReadyAt) return;
      powerReadyAt = Infinity;
    }
    try {
      last = sendCommand(remote, command, last);
      await last;
    } catch (error) {
      fail(current, error);
    } finally {
      if (command === 'power' && current === attempt) {
        powerReadyAt = performance.now() + 350;
      }
    }
  }

  function suspend() {
    if (closed) return;
    ready = false;
    attempt++;
    update({ status: 'Sin conexión' });
  }

  function close() {
    if (closed) return;
    closed = true;
    ready = false;
    attempt++;
    void remote.disconnect().catch(() => undefined);
  }

  return { connect, send, suspend, close };
}
