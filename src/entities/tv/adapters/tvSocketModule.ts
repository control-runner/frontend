import { requireOptionalNativeModule, type NativeModule } from 'expo';
import type { TvReply } from '../domain/ports/TvRequest';

type Events = {
  open: (event: { id: number; fingerprint: string; name: string }) => void;
  message: (event: { id: number; text: string }) => void;
  close: (event: { id: number; untrusted: boolean; refused: boolean }) => void;
};
declare class TvSocketModule extends NativeModule<Events> {
  open(id: number, url: string, pin: string | null): void;
  send(id: number, text: string): void;
  proof(id: number, code: string): string;
  close(id: number): void;
  wake(host: string, macs: string[]): void;
  request(
    url: string,
    options: {
      method: string;
      headers: Record<string, string>;
      body: string | null;
      pin: string | null;
      timeoutMs: number;
    },
  ): Promise<TvReply | { failure: 'untrusted' | 'late' | 'unreachable' }>;
}

export const tvSocketModule =
  requireOptionalNativeModule<TvSocketModule>('TvSocket');
