import { t, type Phrase } from '@/shared/i18n';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useProfiles } from '@/entities/profile/profiles';
import {
  confirmEmail,
  requestReset,
  resendCode,
  resetPassword,
  signIn,
  signUp,
} from '@/features/account/account';
import { CodeField, Field, GlowButton, LinkButton } from '@/shared/form';
import { colors } from '@/shared/theme';
import { confirm, Status, styles, useAction } from './accountForm';

type Step = 'signIn' | 'signUp' | 'verify' | 'forgot' | 'reset';

const TITLE: Record<Step, Phrase> = {
  signIn: 'Inicia sesión',
  signUp: 'Crea tu cuenta',
  verify: 'Confirma tu correo',
  forgot: 'Recupera tu contraseña',
  reset: 'Elige una contraseña nueva',
};
const HELP: Record<Step, Phrase> = {
  signIn: 'Tus perfiles y teles, iguales en todos tus teléfonos.',
  signUp: 'Te enviaremos un código para confirmar tu correo.',
  verify:
    'Escribe el código que enviamos a tu correo. Si no llega, revisa el spam. Si ya tenías cuenta, vuelve y usa «Olvidé mi contraseña».',
  forgot: 'Te enviaremos un código para cambiar tu contraseña.',
  reset:
    'Si ese correo tiene cuenta, recibirás un código. Escríbelo con tu nueva contraseña.',
};
const SUBMIT: Record<Step, Phrase> = {
  signIn: 'Iniciar sesión',
  signUp: 'Crear cuenta',
  verify: 'Confirmar correo',
  forgot: 'Enviar código',
  reset: 'Cambiar contraseña',
};

/** Entrar, crear cuenta, confirmar el correo y recuperar la contraseña. */
export function AuthForm() {
  const { owner } = useProfiles();
  const { busy, error, setError, run } = useAction();
  const [step, setStep] = useState<Step>('signIn');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [resent, setResent] = useState(false);

  const email = address.trim();
  const asksCode = step === 'verify' || step === 'reset';
  const asksPassword = step !== 'verify' && step !== 'forgot';
  const isNewPassword = step === 'signUp' || step === 'reset';

  function go(next: Step) {
    setStep(next);
    setCode('');
    setResent(false);
    setError('');
    if (next !== 'verify') setPassword('');
  }

  async function submit() {
    setResent(false);
    switch (step) {
      case 'signIn':
        if (!(await signIn(email, password))) go('verify');
        return;
      case 'signUp':
        await signUp(email, password);
        return go('verify');
      case 'verify':
        return confirmEmail(email, password, code);
      case 'forgot':
        await requestReset(email);
        return go('reset');
      case 'reset':
        return resetPassword(email, password, code);
    }
  }

  function onSubmit() {
    if (!owner || step === 'forgot') return void run(submit);
    confirm(
      t('¿Continuar?'),
      t(
        'Si entras con otra cuenta, se borrarán de este teléfono los perfiles anteriores y sus cambios sin sincronizar.',
      ),
      t('Continuar'),
      () => void run(submit),
    );
  }

  async function resend() {
    setResent(false);
    await (step === 'verify' ? resendCode(email) : requestReset(email));
    setResent(true);
  }

  return (
    <>
      <View style={{ gap: 6, marginBottom: 6 }}>
        <Text accessibilityRole="header" style={styles.title}>
          {t(TITLE[step])}
        </Text>
        <Text style={styles.detail}>{t(HELP[step])}</Text>
      </View>
      {asksCode ? (
        <>
          <Text style={[styles.detail, { color: colors.text }]}>{email}</Text>
          <CodeField value={code} onChangeText={setCode} editable={!busy} />
        </>
      ) : (
        <Field
          label={t('Correo electrónico')}
          value={address}
          onChangeText={setAddress}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          editable={!busy}
        />
      )}
      {asksPassword && (
        <Field
          key={isNewPassword ? 'new' : 'current'}
          label={
            isNewPassword
              ? t('Contraseña (mínimo 8 caracteres)')
              : t('Contraseña')
          }
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType={isNewPassword ? 'newPassword' : 'password'}
          autoComplete={isNewPassword ? 'new-password' : 'current-password'}
          editable={!busy}
        />
      )}
      {step === 'signIn' && (
        <View style={{ alignSelf: 'flex-end', marginVertical: -8 }}>
          <LinkButton
            label={t('Olvidé mi contraseña')}
            disabled={busy}
            onPress={() => {
              go('forgot');
            }}
          />
        </View>
      )}
      <Status busy={false} error={error} />
      {resent && (
        <Text accessibilityLiveRegion="polite" style={styles.detail}>
          {t('Código solicitado. Se envía uno por minuto como máximo.')}
        </Text>
      )}
      <GlowButton
        label={busy ? t('Un momento…') : t(SUBMIT[step])}
        disabled={
          busy ||
          !email ||
          (asksPassword && password.length < 8) ||
          (asksCode && code.length < 6)
        }
        onPress={onSubmit}
      />
      {asksCode && (
        <LinkButton
          hint={t('¿No llegó?')}
          label={t('Reenviar código')}
          disabled={busy}
          onPress={() => void run(resend)}
        />
      )}
      {step === 'signIn' ? (
        <LinkButton
          hint={t('¿No tienes cuenta?')}
          label={t('Crear cuenta')}
          disabled={busy}
          onPress={() => {
            go('signUp');
          }}
        />
      ) : (
        <LinkButton
          hint={step === 'signUp' ? t('¿Ya tienes cuenta?') : undefined}
          label={step === 'signUp' ? t('Inicia sesión') : t('Volver al inicio')}
          disabled={busy}
          onPress={() => {
            go('signIn');
          }}
        />
      )}
    </>
  );
}
