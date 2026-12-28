export const BRANDS = {
  roku: 'Roku',
  samsung: 'Samsung',
  lg: 'LG',
  googletv: 'Google TV',
  firetv: 'Fire TV',
  vizio: 'Vizio',
  panasonic: 'Panasonic',
  philips: 'Philips',
} as const;

export type BrandId = keyof typeof BRANDS;

export interface TVIdentity {
  id: string;
  name: string;
}

export interface ConnectedTv extends TVIdentity {
  macs?: string[];
}

export interface FoundTv extends TVIdentity {
  brandId: BrandId;
  host: string;
}

export interface TVDevice extends FoundTv {
  isDefault: boolean;
}
