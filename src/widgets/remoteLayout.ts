/** Diámetro de la cruceta: grande, pero deja sitio al resto sin desplazar. */
export const padSize = (width: number, height: number) =>
  Math.round(
    Math.max(200, Math.min(width - 84, height * 0.35, height - 430, 330)),
  );
