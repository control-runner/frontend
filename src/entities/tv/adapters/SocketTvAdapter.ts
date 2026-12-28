import { TVRemoteError, type TVRemotePort } from '../domain/ports/TVRemotePort';
import type { TVStatus } from '../domain/ports/TVRemotePort';
import type { SocketOptions, TvSocket } from '../domain/ports/TvSocket';
import type { RemoteCommand } from '../domain/remoteCommand';
import type { ConnectedTv, TVIdentity } from '../domain/tv';

export const REPLY_MS = 5000;
export const PROMPT_MS = 60_000;

export function readJson<T>(
  text: string,
  reviver?: (key: string, value: unknown) => unknown,
): Partial<T> | undefined {
  try {
    const value: unknown = JSON.parse(text, reviver);
    return value && typeof value === 'object' ? value : undefined;
  } catch {
    return;
  }
}

export abstract class SocketTvAdapter implements TVRemotePort {
  private sockets: TvSocket[] = [];
  private pending?: Promise<ConnectedTv>;
  private id?: string;
  private closed = false;

  constructor(
    protected readonly host: string,
    protected readonly options: SocketOptions,
  ) {}

  protected abstract open(): Promise<ConnectedTv>;
  protected abstract press(command: RemoteCommand): void;
  abstract probe(timeoutMs: number): Promise<TVIdentity>;

  connect(): Promise<ConnectedTv> {
    this.pending ??= this.start().finally(() => {
      this.pending = undefined;
    });
    return this.pending;
  }

  async sendKey(command: RemoteCommand): Promise<void> {
    if (!this.sockets.length || this.sockets.some(({ isOpen }) => !isOpen)) {
      const { id } = this;
      if ((await this.connect()).id !== id)
        throw new TVRemoteError('unexpected');
    }
    this.press(command);
  }

  disconnect(): Promise<void> {
    this.closed = true;
    this.release();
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

  protected async openSocket(
    url: string,
    pin?: string,
    timeoutMs = REPLY_MS,
  ): Promise<TvSocket> {
    if (this.closed) throw new TVRemoteError('unreachable');
    const socket = await this.options.openSocket(url, { pin, timeoutMs });
    if (this.closed) {
      socket.close();
      throw new TVRemoteError('unreachable');
    }
    this.sockets.push(socket);
    return socket;
  }

  private async start() {
    this.release();
    try {
      const identity = await this.open();
      this.id = identity.id;
      return identity;
    } catch (error) {
      this.release();
      throw error;
    }
  }

  protected release() {
    for (const socket of this.sockets) socket.close();
    this.sockets = [];
  }
}
