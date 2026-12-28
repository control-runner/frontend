import {
  TVRemoteError,
  type TVRemotePort,
} from '@/entities/tv/domain/ports/TVRemotePort';
import type { ConnectedTv } from '@/entities/tv/domain/tv';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';
import { t } from '@/shared/i18n';
import { errorMessage } from './errorMessage';
import { sendCommand } from './sendCommand';

export type RemoteState = {
  status:
    | 'Conectando'
    | 'Conectada'
    | 'Encendiendo'
    | 'Sin conexión'
    | 'Bloqueada'
    | 'Otra TV';
  error?: string;
};

const WAKE_MS = 30_000;
const WAKE_PAUSE_MS = 1500;
const SETTLE_MS = 2500;

export interface PowerOptions {
  learn: (macs?: string[]) => void;
  wake: () => void;
  help: () => string;
  wait?: (ms: number) => Promise<void>;
}

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export function createRemoteSession(
  remote: TVRemotePort,
  id: string,
  update: (state: RemoteState) => void,
  { learn, wake, help, wait = pause }: PowerOptions,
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

  function begin(status: RemoteState['status']) {
    powerReadyAt = 0;
    last = Promise.resolve();
    ready = false;
    update({ status });
    return ++attempt;
  }

  function recognize(identity: ConnectedTv) {
    if (identity.id === id) {
      learn(identity.macs);
      return true;
    }
    update({
      status: 'Otra TV',
      error: t(
        'Esta IP pertenece a otra TV. Vuelve a agregar la tuya con su IP actual.',
      ),
    });
    return false;
  }

  async function connect() {
    if (closed) return;
    const current = begin('Conectando');
    try {
      const identity = await remote.connect();
      if (current !== attempt || !recognize(identity)) return;
      ready = true;
      update({ status: 'Conectada' });
    } catch (error) {
      fail(current, error);
    }
  }

  async function powerOn() {
    if (closed || ready) return;
    const current = begin('Encendiendo');
    const deadline = performance.now() + WAKE_MS;
    for (let asleep = false; current === attempt; asleep = true) {
      try {
        if (asleep) {
          wake();
          await wait(WAKE_PAUSE_MS);
          if (current !== attempt) return;
        }
        const identity = await remote.connect();
        if (current !== attempt || !recognize(identity)) return;
        if (asleep) await wait(SETTLE_MS);
        if (current !== attempt) return;
        await remote.turnOn?.();
        if (current !== attempt) return;
        ready = true;
        update({ status: 'Conectada' });
        return;
      } catch (error) {
        if (current !== attempt) return;
        const silent =
          error instanceof TVRemoteError && error.code === 'unreachable';
        if (silent && performance.now() < deadline) continue;
        fail(current, error);
        if (silent) update({ status: 'Sin conexión', error: help() });
        return;
      }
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

  return { connect, powerOn, send, suspend, close };
}
