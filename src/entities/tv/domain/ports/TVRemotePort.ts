import type { RemoteCommand } from '../remoteCommand';
import type { TVIdentity } from '../tv';

export type TVStatus = 'on' | 'standby' | 'unreachable';

export type TVRemoteErrorCode = 'unreachable' | 'blocked' | 'unexpected';

export class TVRemoteError extends Error {
  constructor(readonly code: TVRemoteErrorCode) {
    super(`TV remote error: ${code}`);
    this.name = 'TVRemoteError';
  }
}

/** Todos los métodos, salvo getStatus con una TV apagada, rechazan con TVRemoteError. */
export interface TVRemotePort {
  connect(): Promise<TVIdentity>;
  disconnect(): Promise<void>;
  sendKey(command: RemoteCommand): Promise<void>;
  getStatus(): Promise<TVStatus>;
}
