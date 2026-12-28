import type { RemoteCommand } from '../remoteCommand';
import type { ConnectedTv } from '../tv';

export type TVStatus = 'on' | 'standby' | 'unreachable';

export type TVRemoteErrorCode =
  | 'unreachable'
  | 'blocked'
  | 'unexpected'
  | 'denied'
  | 'untrusted'
  | 'unsupported'
  | 'protected';

export class TVRemoteError extends Error {
  constructor(
    readonly code: TVRemoteErrorCode,
    readonly late = false,
  ) {
    super(`TV remote error: ${code}`);
    this.name = 'TVRemoteError';
  }
}

export interface TVRemotePort {
  connect(): Promise<ConnectedTv>;
  disconnect(): Promise<void>;
  sendKey(command: RemoteCommand): Promise<void>;
  getStatus(): Promise<TVStatus>;
  turnOn?(): Promise<void>;
}
