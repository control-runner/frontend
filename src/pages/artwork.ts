/** `assets/welcome.png`: `center` es la altura media del control y la tele. */
export const ARTWORK = { width: 852, height: 2346, center: 868 };

/**
 * Centra el control y la tele en el espacio libre sobre el texto. La imagen
 * tiene fondo de sobra arriba; nunca se baja más de lo que ese fondo cubre.
 */
export function artworkTop(
  screenWidth: number,
  space: { y: number; height: number },
) {
  const scale = screenWidth / ARTWORK.width;
  return Math.min(0, space.y + space.height / 2 - ARTWORK.center * scale);
}
