export interface TvRequestOptions {
  method: 'GET' | 'POST' | 'PUT';
  headers?: Record<string, string>;
  body?: string;
  pin?: string;
  timeoutMs: number;
}

export interface TvReply {
  status: number;
  body: string;
  fingerprint: string;
}

export type TvRequest = (
  url: string,
  options: TvRequestOptions,
) => Promise<TvReply>;
