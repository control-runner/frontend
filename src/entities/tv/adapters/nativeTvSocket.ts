import { TVRemoteError } from '../domain/ports/TVRemotePort';
import type { OpenSocket, TvSocket } from '../domain/ports/TvSocket';
import { tvSocketModule } from './tvSocketModule';

let lastId = 0;

export const openNativeSocket: OpenSocket = (url, { pin, timeoutMs }) => {
  if (!tvSocketModule) return Promise.reject(new TVRemoteError('unsupported'));
  const module = tvSocketModule;
  const id = ++lastId;

  return new Promise<TvSocket>((resolve, reject) => {
    const waiting = new Set<{
      take: (message: string) => void;
      fail: (error: TVRemoteError) => void;
    }>();
    let isOpen = false;

    const end = (error: TVRemoteError) => {
      clearTimeout(timer);
      for (const subscription of subscriptions) subscription.remove();
      isOpen = false;
      reject(error);
      for (const { fail } of [...waiting]) fail(error);
    };
    const close = () => {
      module.close(id);
      end(new TVRemoteError('unreachable'));
    };
    const timer = setTimeout(close, timeoutMs);

    const subscriptions = [
      module.addListener('open', (event) => {
        if (event.id !== id) return;
        clearTimeout(timer);
        isOpen = true;
        resolve({
          fingerprint: event.fingerprint,
          name: event.name,
          get isOpen() {
            return isOpen;
          },
          send: (text) => {
            module.send(id, text);
          },
          listen: (take) => {
            waiting.add({ take, fail: () => undefined });
          },
          proof: (code) => module.proof(id, code),
          waitFor: (pick, limit) =>
            new Promise((done, failed) => {
              if (!isOpen) {
                failed(new TVRemoteError('unreachable'));
                return;
              }
              const finish = () => {
                clearTimeout(expiry);
                waiting.delete(waiter);
              };
              const waiter = {
                take: (message: string) => {
                  const value = pick(message);
                  if (value === undefined) return;
                  finish();
                  done(value);
                },
                fail: (error: TVRemoteError) => {
                  finish();
                  failed(error);
                },
              };
              const expiry = setTimeout(() => {
                waiter.fail(new TVRemoteError('unreachable'));
              }, limit);
              waiting.add(waiter);
            }),
          close,
        });
      }),
      module.addListener('message', (event) => {
        if (event.id !== id) return;
        for (const { take } of [...waiting]) take(event.text);
      }),
      module.addListener('close', (event) => {
        if (event.id !== id) return;
        end(
          new TVRemoteError(
            event.untrusted
              ? 'untrusted'
              : event.refused
                ? 'denied'
                : 'unreachable',
          ),
        );
      }),
    ];
    module.open(id, url, pin ?? null);
  });
};
