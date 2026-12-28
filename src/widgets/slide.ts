const TAP = 6;

export const slideCompletes = (dx: number, max: number) =>
  max > 0 && (Math.abs(dx) < TAP || dx >= max * 0.6);

export const dragStarts = (dx: number, dy: number, scrolled: number) =>
  scrolled <= 0 && dy > 8 && dy > Math.abs(dx) * 1.2;

export const dragCloses = (dy: number, velocity: number) =>
  dy > 110 || (dy > 20 && velocity > 0.8);
