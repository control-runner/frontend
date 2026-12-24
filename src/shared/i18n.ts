import { en } from './en';

export type Language = 'es' | 'en';
export type Phrase = keyof typeof en;

let language: Language = 'es';
const listeners = new Set<() => void>();

export const currentLanguage = () => language;

export function changeLanguage(next: Language) {
  language = next;
  for (const listener of listeners) listener();
}

export function onLanguageChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Lo elegido por el usuario manda; si no, el idioma del teléfono. */
export function pickLanguage(saved: string | null, locale: string): Language {
  if (saved === 'es' || saved === 'en') return saved;
  return /^es\b/i.test(locale) ? 'es' : 'en';
}

/** Traduce al idioma actual y rellena los huecos `{nombre}`. */
export function t(phrase: Phrase, values: Record<string, string> = {}) {
  const text = language === 'en' ? en[phrase] : phrase;
  return text.replace(/\{(\w+)\}/g, (gap, name: string) => values[name] ?? gap);
}
