import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';

const STEP = 46;
const TAP = 14;

const direction = (dx: number, dy: number): RemoteCommand =>
  Math.abs(dx) > Math.abs(dy)
    ? dx > 0
      ? 'right'
      : 'left'
    : dy > 0
      ? 'down'
      : 'up';

/**
 * Traduce un gesto a teclas: un paso por cada tramo recorrido, al menos uno si
 * el gesto es corto y rápido, y OK si solo se tocó.
 */
export function createSwipe(send: (command: RemoteCommand) => void) {
  let anchor = { x: 0, y: 0 };
  let moved = false;
  return {
    start() {
      anchor = { x: 0, y: 0 };
      moved = false;
    },
    move(x: number, y: number) {
      let dx = x - anchor.x;
      let dy = y - anchor.y;
      while (Math.max(Math.abs(dx), Math.abs(dy)) >= STEP) {
        const command = direction(dx, dy);
        const horizontal = command === 'left' || command === 'right';
        anchor = horizontal
          ? { x: anchor.x + Math.sign(dx) * STEP, y }
          : { x, y: anchor.y + Math.sign(dy) * STEP };
        moved = true;
        send(command);
        dx = x - anchor.x;
        dy = y - anchor.y;
      }
    },
    end(x: number, y: number) {
      if (moved) return;
      send(Math.hypot(x, y) < TAP ? 'ok' : direction(x, y));
    },
  };
}
