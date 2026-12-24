import { t } from '@/shared/i18n';
import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { useAccount } from '@/features/account/account';
import { Notice } from '@/shared/Screen';
import { colors } from '@/shared/theme';

/** Ejecuta una acción a la vez y guarda su error para mostrarlo. */
export function useAction() {
  const { busy } = useAccount();
  const [error, setError] = useState('');
  const running = useRef(false);

  async function run(action: () => Promise<unknown>) {
    if (busy || running.current) return;
    running.current = true;
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t('No se pudo completar la operación.'),
      );
    } finally {
      running.current = false;
    }
  }
  return { busy, error, setError, run };
}

export function confirm(
  title: string,
  message: string,
  label: string,
  onPress: () => void,
) {
  Alert.alert(title, message, [
    { text: t('Cancelar'), style: 'cancel' },
    { text: label, style: 'destructive', onPress },
  ]);
}

export function Status({ busy, error }: { busy: boolean; error: string }) {
  return (
    <>
      {busy && (
        <Text accessibilityLiveRegion="polite" style={styles.detail}>
          {t('Procesando…')}
        </Text>
      )}
      {error && <Notice message={error} />}
    </>
  );
}

export const styles = StyleSheet.create({
  title: {
    color: colors.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  detail: { color: colors.muted, fontSize: 16, lineHeight: 23 },
});
