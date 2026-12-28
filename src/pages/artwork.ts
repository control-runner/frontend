export const ARTWORK = { width: 852, height: 2346, center: 868 };

export function artworkTop(
  screenWidth: number,
  space: { y: number; height: number },
) {
  const scale = screenWidth / ARTWORK.width;
  return Math.min(0, space.y + space.height / 2 - ARTWORK.center * scale);
}
