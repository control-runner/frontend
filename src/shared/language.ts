import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform, Settings } from 'react-native';
import {
  changeLanguage,
  currentLanguage,
  onLanguageChange,
  pickLanguage,
  type Language,
} from './i18n';

const KEY = 'app.language';

function savedLanguage() {
  try {
    return SecureStore.getItem(KEY);
  } catch {
    return null;
  }
}

function phoneLocale() {
  const languages: unknown =
    Platform.OS === 'ios' ? Settings.get('AppleLanguages') : undefined;
  return Array.isArray(languages) && typeof languages[0] === 'string'
    ? languages[0]
    : Intl.DateTimeFormat().resolvedOptions().locale;
}

changeLanguage(pickLanguage(savedLanguage(), phoneLocale()));

export function saveLanguage(next: Language) {
  changeLanguage(next);
  try {
    SecureStore.setItem(KEY, next);
  } catch {
    return;
  }
}

export function useLanguage() {
  return useSyncExternalStore(onLanguageChange, currentLanguage);
}
