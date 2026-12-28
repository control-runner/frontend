import {
  TVRemoteError,
  type TVRemotePort,
  type TVStatus,
} from '../domain/ports/TVRemotePort';
import type {
  TvReply,
  TvRequest,
  TvRequestOptions,
} from '../domain/ports/TvRequest';
import type { PairingOptions, TvSecret } from '../domain/ports/TvSocket';
import type { RemoteCommand } from '../domain/remoteCommand';
import type { TVIdentity } from '../domain/tv';
import { REPLY_MS } from './SocketTvAdapter';

export interface PinOptions extends PairingOptions {
  request: TvRequest;
}

export abstract class PinTvAdapter implements TVRemotePort {
  private pending?: Promise<TVIdentity>;
  private secret?: TvSecret;
  private closed = false;

  constructor(
    protected readonly host: string,
    protected readonly options: PinOptions,
  ) {}

  abstract probe(timeoutMs: number): Promise<TVIdentity>;
  protected abstract check(secret: TvSecret): Promise<void>;
  protected abstract pair(): Promise<TvSecret>;
  protected abstract powerOn(secret: TvSecret): Promise<void>;
  protected abstract press(
    command: RemoteCommand,
    secret: TvSecret,
  ): Promise<void>;

  connect(): Promise<TVIdentity> {
    this.pending ??= this.start().finally(() => {
      this.pending = undefined;
    });
    return this.pending;
  }

  async sendKey(command: RemoteCommand): Promise<void> {
    if (!this.secret) await this.connect();
    if (this.secret) await this.press(command, this.secret);
  }

  async turnOn(): Promise<void> {
    if (this.secret) await this.powerOn(this.secret);
  }

  disconnect(): Promise<void> {
    this.closed = true;
    return Promise.resolve();
  }

  async getStatus(): Promise<TVStatus> {
    try {
      await this.probe(REPLY_MS);
      return 'on';
    } catch {
      return 'unreachable';
    }
  }

  protected request(
    url: string,
    options: Omit<TvRequestOptions, 'timeoutMs'>,
    timeoutMs = REPLY_MS,
  ): Promise<TvReply> {
    this.assertOpen();
    return this.options.request(url, { ...options, timeoutMs });
  }

  protected async askPin(wrong: boolean): Promise<string> {
    const { onCode } = this.options;
    if (!onCode) throw new TVRemoteError('denied');
    return onCode({ wrong, length: 4, letters: false });
  }

  protected assertOpen() {
    if (this.closed) throw new TVRemoteError('unreachable');
  }

  private async start() {
    const { secrets, fresh } = this.options;
    this.secret = undefined;
    const identity = await this.probe(REPLY_MS);
    let secret = fresh ? null : secrets.load(identity.id);
    if (secret && !(await this.remembers(secret))) secret = null;
    if (!secret) {
      secret = await this.pair();
      this.assertOpen();
      secrets.save(identity.id, secret);
    }
    this.secret = secret;
    return identity;
  }

  private async remembers(secret: TvSecret) {
    try {
      await this.check(secret);
      return true;
    } catch (error) {
      if (error instanceof TVRemoteError && error.code === 'denied')
        return false;
      throw error;
    }
  }
}
