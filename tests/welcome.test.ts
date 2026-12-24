import { expect, it } from 'bun:test';
import { needsWelcome } from '@/features/account/entry';
import { ARTWORK, artworkTop } from '@/pages/artwork';
import { dragCloses, dragStarts, slideCompletes } from '@/widgets/slide';

it('sin cuenta empieza en la bienvenida, y desde la app se puede volver a ella', () => {
  const state = { accountsEnabled: true, owner: null, entry: 'start' } as const;
  expect(needsWelcome(state)).toBe(true);
  expect(needsWelcome({ ...state, entry: 'guest' })).toBe(false);
  expect(needsWelcome({ ...state, entry: 'login' })).toBe(true);
  expect(needsWelcome({ ...state, owner: 'a' })).toBe(false);
  expect(needsWelcome({ ...state, owner: 'a', entry: 'login' })).toBe(true);
  expect(
    needsWelcome({ ...state, accountsEnabled: false, entry: 'login' }),
  ).toBe(false);
});

it('el deslizador se activa al 60 % o con un toque, no a medias ni hacia atrás', () => {
  expect(slideCompletes(180, 300)).toBe(true);
  expect(slideCompletes(0, 300)).toBe(true);
  expect(slideCompletes(100, 300)).toBe(false);
  expect(slideCompletes(-200, 300)).toBe(false);
  expect(slideCompletes(0, 0)).toBe(false);
});

it('el cajón se cierra al bajarlo bastante o con un gesto rápido', () => {
  expect(dragCloses(150, 0)).toBe(true);
  expect(dragCloses(40, 1.2)).toBe(true);
  expect(dragCloses(40, 0.1)).toBe(false);
  expect(dragCloses(5, 2)).toBe(false);
});

it('centra la imagen en el espacio libre sin dejar un hueco arriba', () => {
  const screens = [
    { width: 375, y: 20, height: 280 },
    { width: 393, y: 59, height: 430 },
    { width: 360, y: 24, height: 270 },
    { width: 820, y: 24, height: 780 },
  ];
  for (const { width, ...space } of screens) {
    const top = artworkTop(width, space);
    const center = top + (ARTWORK.center * width) / ARTWORK.width;
    expect(center).toBeCloseTo(space.y + space.height / 2);
    expect(top).toBeLessThanOrEqual(0);
  }
  expect(artworkTop(300, { y: 0, height: 5000 })).toBe(0);
});

it('el arrastre del cajón empieza solo hacia abajo y sin contenido desplazado', () => {
  expect(dragStarts(0, 20, 0)).toBe(true);
  expect(dragStarts(3, 5, 0)).toBe(false);
  expect(dragStarts(0, -20, 0)).toBe(false);
  expect(dragStarts(30, 20, 0)).toBe(false);
  expect(dragStarts(0, 20, 60)).toBe(false);
});
