import { useCallback, useRef, useState } from 'react';
import { Text } from 'react-native';
import { TVRemoteError } from '@/entities/tv/domain/ports/TVRemotePort';
import type { CodeRequest } from '@/entities/tv/domain/ports/TvSocket';
import { CodeField, GlowButton } from '@/shared/form';
import { t } from '@/shared/i18n';
import { Notice } from '@/shared/Screen';
import { styles } from './accountForm';
import { BottomDrawer } from './BottomDrawer';

export function usePairingCode() {
  const [step, setStep] = useState<'closed' | 'asking' | 'wrong' | 'sent'>(
    'closed',
  );
  const [code, setCode] = useState('');
  const [shape, setShape] = useState({ length: 6, letters: true });
  const request = useRef<{
    answer: (code: string) => void;
    cancel: () => void;
  } | null>(null);

  const close = useCallback(() => {
    request.current?.cancel();
    request.current = null;
    setStep('closed');
    setCode('');
  }, []);

  const ask = useCallback(
    ({ wrong, length, letters }: CodeRequest) =>
      new Promise<string>((resolve, reject) => {
        request.current = {
          answer: resolve,
          cancel: () => {
            reject(new TVRemoteError('denied'));
          },
        };
        setCode('');
        setShape({ length, letters });
        setStep(wrong ? 'wrong' : 'asking');
      }),
    [],
  );

  const sent = step === 'sent';
  const drawer = (
    <BottomDrawer open={step !== 'closed'} onClose={close}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('Escribe el código')}
      </Text>
      <Text style={styles.detail}>
        {t('Míralo en la pantalla de tu tele. Solo se pide una vez.')}
      </Text>
      <CodeField
        {...shape}
        label={t('Código de la tele')}
        value={code}
        onChangeText={setCode}
        editable={!sent}
      />
      {step === 'wrong' && (
        <Notice
          message={t(
            'Ese código no coincide. Revísalo en la pantalla de la tele.',
          )}
        />
      )}
      <GlowButton
        label={sent ? t('Un momento…') : t('Conectar')}
        disabled={sent || code.length !== shape.length}
        onPress={() => {
          setStep('sent');
          request.current?.answer(code);
        }}
      />
    </BottomDrawer>
  );
  return { ask, close, drawer };
}
