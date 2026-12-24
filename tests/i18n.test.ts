import { afterEach, expect, it } from 'bun:test';
import { TVRemoteError } from '@/entities/tv/domain/ports/TVRemotePort';
import { errorMessage } from '@/features/send-command/errorMessage';
import { en } from '@/shared/en';
import {
  changeLanguage,
  onLanguageChange,
  pickLanguage,
  t,
} from '@/shared/i18n';

afterEach(() => {
  changeLanguage('es');
});

it('la elección guardada manda sobre el idioma del teléfono', () => {
  expect(pickLanguage('en', 'es-MX')).toBe('en');
  expect(pickLanguage('es', 'en-US')).toBe('es');
  expect(pickLanguage(null, 'es-MX')).toBe('es');
  expect(pickLanguage('otro', 'es')).toBe('es');
  expect(pickLanguage(null, 'en-US')).toBe('en');
  expect(pickLanguage(null, 'fr-FR')).toBe('en');
});

it('cambiar el idioma traduce textos y errores, y avisa a las pantallas', () => {
  let changes = 0;
  const stop = onLanguageChange(() => changes++);
  expect(t('Mis TVs')).toBe('Mis TVs');
  changeLanguage('en');
  expect(t('Mis TVs')).toBe('My TVs');
  expect(errorMessage(new TVRemoteError('blocked'))).toStartWith('Your Roku');
  stop();
  changeLanguage('es');
  expect(changes).toBe(1);
});

it('rellena los huecos sin interpretar los nombres', () => {
  const values = { tv: 'Sala {profile} $&', profile: 'Casa' };
  expect(t('Se quitará {tv} de {profile}.', values)).toBe(
    'Se quitará Sala {profile} $& de Casa.',
  );
});

it('toda traducción tiene texto y los mismos huecos', () => {
  const gaps = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [es, english] of Object.entries(en)) {
    expect(english.trim()).not.toBe('');
    expect(gaps(english)).toEqual(gaps(es));
  }
});
