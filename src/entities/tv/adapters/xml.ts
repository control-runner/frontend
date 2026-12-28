const XML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

export function readTag(xml: string, tag: string): string | undefined {
  const value = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1]?.trim();
  return (
    value
      ?.replace(/&#(\d{1,6});/g, (_, code: string) =>
        String.fromCodePoint(Number(code)),
      )
      .replace(
        /&(amp|lt|gt|quot|apos);/g,
        (_, name: string) => XML_ENTITIES[name],
      ) || undefined
  );
}
