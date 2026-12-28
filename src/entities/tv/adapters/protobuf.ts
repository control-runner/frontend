export type Field = [
  number: number,
  value: number | string | { hex: string } | Field[],
];

const VARINT = 0;
const BYTES = 2;
const FIXED = new Map([
  [1, 8],
  [5, 4],
]);

export function toHex(bytes: number[]) {
  return bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string) {
  return Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
}

function varint(value: number): number[] {
  return value < 0x80
    ? [value]
    : [(value % 0x80) + 0x80, ...varint(Math.floor(value / 0x80))];
}

export function encode(fields: Field[]): string {
  return fields
    .map(([number, value]) => {
      if (typeof value === 'number')
        return toHex([...varint(number * 8 + VARINT), ...varint(value)]);
      const content =
        typeof value === 'string'
          ? toHex([...new TextEncoder().encode(value)])
          : Array.isArray(value)
            ? encode(value)
            : value.hex;
      return (
        toHex([...varint(number * 8 + BYTES), ...varint(content.length / 2)]) +
        content
      );
    })
    .join('');
}

export function decode(hex: string): Map<number, number | string> {
  const bytes = fromHex(hex);
  const fields = new Map<number, number | string>();
  let at = 0;
  const next = () => {
    let value = 0;
    for (let scale = 1; at < bytes.length; scale *= 0x80) {
      const byte = bytes[at++];
      value += (byte % 0x80) * scale;
      if (byte < 0x80) return value;
    }
    return NaN;
  };
  while (at < bytes.length) {
    const key = next();
    const type = key % 8;
    const number = Math.floor(key / 8);
    if (type === VARINT) {
      const value = next();
      if (Number.isNaN(value)) return new Map();
      fields.set(number, value);
      continue;
    }
    const size = type === BYTES ? next() : (FIXED.get(type) ?? NaN);
    if (!(at + size <= bytes.length)) return new Map();
    fields.set(number, hex.slice(at * 2, (at + size) * 2));
    at += size;
  }
  return fields;
}

export function readText(value: number | string | undefined) {
  return typeof value === 'string'
    ? new TextDecoder().decode(new Uint8Array(fromHex(value)))
    : '';
}
