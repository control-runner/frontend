import { expect, it, mock } from 'bun:test';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';
import { createSwipe } from '@/features/send-command/swipe';
import { createRepeater } from '@/shared/repeat';
import { padSize } from '@/widgets/remoteLayout';

it('repite mientras se mantiene presionado y se detiene al soltar', async () => {
  const repeater = createRepeater(10);
  const action = mock(() => {});
  repeater.start(action);
  expect(action).toHaveBeenCalledTimes(1);
  await Bun.sleep(45);
  repeater.stop();
  const total = action.mock.calls.length;
  expect(total).toBeGreaterThan(2);
  await Bun.sleep(30);
  expect(action).toHaveBeenCalledTimes(total);
});

it('al volver a presionar no quedan dos repeticiones a la vez', async () => {
  const repeater = createRepeater(10);
  const first = mock(() => {});
  repeater.start(first);
  repeater.start(() => {});
  await Bun.sleep(30);
  repeater.stop();
  expect(first).toHaveBeenCalledTimes(1);
});

it('la cruceta cabe en teléfonos chicos y no crece sin límite', () => {
  expect(padSize(360, 640)).toBe(210);
  expect(padSize(393, 852)).toBe(298);
  expect(padSize(820, 1180)).toBe(330);
  expect(padSize(320, 480)).toBe(200);
});

function gesture(...points: [number, number][]) {
  const sent: RemoteCommand[] = [];
  const swipe = createSwipe((command) => sent.push(command));
  swipe.start();
  for (const [x, y] of points) swipe.move(x, y);
  const [x, y] = points.at(-1) ?? [0, 0];
  swipe.end(x, y);
  return sent;
}

it('en el panel táctil, tocar es OK aunque el dedo tiemble', () => {
  expect(gesture()).toEqual(['ok']);
  expect(gesture([4, -6])).toEqual(['ok']);
});

it('un gesto corto mueve una vez en cada dirección', () => {
  expect(gesture([30, 5])).toEqual(['right']);
  expect(gesture([-30, 5])).toEqual(['left']);
  expect(gesture([5, 30])).toEqual(['down']);
  expect(gesture([5, -30])).toEqual(['up']);
});

it('un gesto largo mueve un paso por tramo, sin OK al soltar', () => {
  expect(gesture([60, 2], [100, 4], [150, 6])).toEqual([
    'right',
    'right',
    'right',
  ]);
  expect(gesture([0, 140])).toEqual(['down', 'down', 'down']);
});

it('permite cambiar de dirección sin levantar el dedo', () => {
  expect(gesture([50, 0], [50, 50], [0, 50])).toEqual([
    'right',
    'down',
    'left',
  ]);
});
