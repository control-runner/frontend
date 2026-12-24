export type BrandId = 'roku';

export interface Brand {
  id: BrandId;
  name: string;
  protocol: 'roku-ecp';
  port: number;
}

/** Lo que la propia TV informa de sí misma. `id` no cambia aunque cambie su IP. */
export interface TVIdentity {
  id: string;
  name: string;
}

export interface TVDevice extends TVIdentity {
  brandId: BrandId;
  host: string;
  isDefault: boolean;
}
