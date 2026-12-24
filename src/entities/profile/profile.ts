import type { TVDevice } from '@/entities/tv/domain/tv';

export interface Profile {
  id: string;
  name: string;
  version: number;
  tvs: TVDevice[];
}

export interface LocalProfile extends Profile {
  dirty: boolean;
}

export interface ProfileState {
  profiles: LocalProfile[];
  active: LocalProfile;
  owner: string | null;
  pending: boolean;
  notice: string;
  expired: boolean;
}

export interface ProfileStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  deleteItemAsync(key: string): Promise<void>;
}

export interface ProfileApi {
  list(): Promise<{ status: number; profiles?: Profile[] }>;
  put(profile: Profile): Promise<{ status: number; version?: number }>;
  remove(id: string): Promise<{ status: number }>;
}
