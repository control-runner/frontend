export interface TvSocket {
  readonly fingerprint: string;
  readonly name: string;
  readonly isOpen: boolean;
  send(text: string): void;
  listen(take: (message: string) => void): void;
  proof(code: string): string;
  waitFor<T>(
    pick: (message: string) => T | undefined,
    timeoutMs: number,
  ): Promise<T>;
  close(): void;
}

export type OpenSocket = (
  url: string,
  options: { pin?: string; timeoutMs: number },
) => Promise<TvSocket>;

export interface TvSecret {
  token: string;
  pin: string;
}

export interface SecretStore {
  load(id: string): TvSecret | null;
  save(id: string, secret: TvSecret): void;
  remove(id: string): void;
}

export interface CodeRequest {
  wrong: boolean;
  length: number;
  letters: boolean;
}

export interface PairingOptions {
  secrets: SecretStore;
  onPrompt?: () => void;
  onCode?: (request: CodeRequest) => Promise<string>;
  fresh?: boolean;
}

export interface SocketOptions extends PairingOptions {
  openSocket: OpenSocket;
}
