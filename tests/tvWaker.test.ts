import { expect, it, mock } from 'bun:test';

const saved = new Map<string, string>();
const wake = mock((_host: string, _macs: string[]) => {});
const store = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value),
};
void mock.module('expo-secure-store', () => ({
  ...store,
  deleteItemAsync: () => Promise.resolve(),
}));
void mock.module('expo', () => ({ requireOptionalNativeModule: () => null }));
const { tvWaker } = await import('@/entities/tv/adapters/tvWaker');

const roku = { brandId: 'roku', id: 'a:1', host: '192.168.1.9' } as const;
const waker = tvWaker(roku, store, { wake });

it('sin dirección de red conocida no envía nada', () => {
  waker.learn(['', 'none', '00:00:00:00:00:00']);
  waker.learn();
  waker.wake();
  expect(saved.size).toBe(0);
  expect(wake).not.toHaveBeenCalled();
});

it('recuerda las direcciones válidas de cada tele y le envía la señal', () => {
  waker.learn(['aa:bb:cc:dd:ee:01', 'none', 'AA-BB-CC-DD-EE-02']);
  waker.learn([]);
  waker.wake();
  expect(wake).toHaveBeenCalledWith('192.168.1.9', [
    'aa:bb:cc:dd:ee:01',
    'AA-BB-CC-DD-EE-02',
  ]);
  tvWaker({ ...roku, brandId: 'lg' }, store, { wake }).wake();
  expect(wake).toHaveBeenCalledTimes(1);
});
