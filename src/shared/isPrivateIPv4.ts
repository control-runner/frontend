/** Solo direcciones de red local: evita enviar órdenes a hosts de internet. */
export function isPrivateIPv4(host: string): boolean {
  const octets = host.split('.');
  const isIPv4 =
    octets.length === 4 &&
    octets.every((octet) => /^(0|[1-9]\d{0,2})$/.test(octet) && +octet <= 255);
  if (!isIPv4) return false;

  const [first, second] = octets.map(Number);
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}
