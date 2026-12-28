import { TVRemoteError } from '../domain/ports/TVRemotePort';
import type { TvSecret } from '../domain/ports/TvSocket';
import type { RemoteCommand } from '../domain/remoteCommand';
import type { TVIdentity } from '../domain/tv';
import { askTv } from './askTv';
import { PinTvAdapter } from './PinTvAdapter';
import { readJson, REPLY_MS } from './SocketTvAdapter';
import { readTag } from './xml';

const API_KEY = '0987654321';
const START_MS = 15_000;
const RETRY_MS = 400;
const TOKEN_DELAY_MS = 1000;
const TOKEN_TRIES = 4;

interface Action {
  path: string;
  body?: object;
}

const scan = (direction: 'forward' | 'back') => ({
  path: '/v1/media?action=scan',
  body: { direction, durationInSeconds: '10', speed: '1' },
});
const key = (action: string): Action => ({
  path: `/v1/FireTV?action=${action}`,
});
const KEYS: Record<RemoteCommand, Action | null> = {
  up: key('dpad_up'),
  down: key('dpad_down'),
  left: key('dpad_left'),
  right: key('dpad_right'),
  ok: key('select'),
  back: key('back'),
  home: key('home'),
  options: key('menu'),
  volumeUp: key('volume_up'),
  volumeDown: key('volume_down'),
  mute: key('mute'),
  channelUp: null,
  channelDown: null,
  rewind: scan('back'),
  playPause: { path: '/v1/media?action=play' },
  fastForward: scan('forward'),
  power: key('power'),
};

export class FireTvAdapter extends PinTvAdapter {
  async probe(timeoutMs: number): Promise<TVIdentity> {
    const service = await askTv(this.serviceUrl, timeoutMs);
    if (service.status !== 200 || !service.body.includes('FireTVRemote'))
      throw new TVRemoteError('unexpected');
    const { body } = await askTv(`http://${this.host}:60000/dd.xml`, timeoutMs);
    const id = readTag(body, 'UDN')?.replace(/^uuid:/, '');
    if (!id || !readTag(body, 'modelName')?.startsWith('AFT'))
      throw new TVRemoteError('unexpected');
    return {
      id: id.slice(0, 64),
      name: readTag(body, 'friendlyName')?.slice(0, 100) ?? 'Fire TV',
    };
  }

  protected async check(secret: TvSecret) {
    await this.awake(() => this.call('GET', '/v1/FireTV/keyboard', secret));
  }

  protected powerOn(secret: TvSecret) {
    return this.run(key('wakeup'), secret);
  }

  protected async press(command: RemoteCommand, secret: TvSecret) {
    const action = KEYS[command];
    if (action) await this.run(action, secret);
  }

  private async run(action: Action, secret: TvSecret) {
    const send = () => this.call('POST', action.path, secret, action.body);
    try {
      await send();
    } catch (error) {
      if (!neverArrived(error)) throw error;
      await this.awake(send);
    }
  }

  protected async pair(): Promise<TvSecret> {
    const { status, fingerprint } = await this.awake(() =>
      this.call('POST', '/v1/FireTV/pin/display', undefined, {
        friendlyName: 'Control Runner',
      }),
    );
    if (status !== 200) throw new TVRemoteError('denied');
    const known = { token: '', pin: fingerprint };
    for (let wrong = false; ; wrong = true) {
      const pin = await this.askPin(wrong);
      for (let attempt = 1; ; attempt++) {
        const { body } = await this.call(
          'POST',
          '/v1/FireTV/pin/verify',
          known,
          { pin },
        );
        const token = readJson<{ description: string }>(body)?.description;
        if (!token) break;
        if (token !== 'OK') return { token, pin: fingerprint };
        if (attempt === TOKEN_TRIES) throw new TVRemoteError('denied');
        await wait(TOKEN_DELAY_MS);
      }
    }
  }

  private get serviceUrl() {
    return `http://${this.host}:8009/apps/FireTVRemote`;
  }

  private async awake<T>(action: () => Promise<T>): Promise<T> {
    const { status } = await askTv(this.serviceUrl, REPLY_MS, {
      method: 'POST',
      body: '',
    });
    if (status < 200 || status > 299) throw new TVRemoteError('unexpected');
    const deadline = performance.now() + START_MS;
    for (;;) {
      try {
        return await action();
      } catch (error) {
        if (!neverArrived(error) || performance.now() > deadline) throw error;
      }
      await wait(RETRY_MS);
      this.assertOpen();
    }
  }

  private async call(
    method: 'GET' | 'POST',
    path: string,
    secret?: TvSecret,
    body?: object,
  ) {
    const reply = await this.request(`https://${this.host}:8080${path}`, {
      method,
      pin: secret?.pin,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Api-Key': API_KEY,
        ...(secret?.token && { 'X-Client-Token': secret.token }),
      },
      body: body && JSON.stringify(body),
    });
    if (reply.status === 401 || reply.status === 403)
      throw new TVRemoteError('denied');
    if (reply.status !== 200 && reply.status !== 400)
      throw new TVRemoteError('unexpected');
    return reply;
  }
}

function neverArrived(error: unknown) {
  return (
    error instanceof TVRemoteError &&
    error.code === 'unreachable' &&
    !error.late
  );
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}
