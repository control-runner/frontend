const TAP = 6;

/** Se completa pasado el 60 % del recorrido o con un toque sin arrastrar. */
export const slideCompletes = (dx: number, max: number) =>
  max > 0 && (Math.abs(dx) < TAP || dx >= max * 0.6);

/** Solo hacia abajo y con el contenido arriba: si no, el gesto es de lectura. */
export const dragStarts = (dx: number, dy: number, scrolled: number) =>
  scrolled <= 0 && dy > 8 && dy > Math.abs(dx) * 1.2;

/** El cajón se cierra al bajarlo lo suficiente o con un gesto rápido. */
export const dragCloses = (dy: number, velocity: number) =>
  dy > 110 || (dy > 20 && velocity > 0.8);
