import { t } from '@/shared/i18n';
import { Redirect, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useProfiles } from '@/entities/profile/profiles';
import {
  accountsEnabled,
  changePassword,
  deleteAccount,
  resumeAccount,
  signOut,
  useAccount,
} from '@/features/account/account';
import { setEntry } from '@/features/account/entry';
import { Field, GlowButton } from '@/shared/form';
import { Avatar, count } from '@/shared/rows';
import { Screen } from '@/shared/Screen';
import { colors, glow } from '@/shared/theme';
import {
  confirm,
  Status,
  styles as formStyles,
  useAction,
} from '@/widgets/accountForm';
import { BottomDrawer } from '@/widgets/BottomDrawer';
import { BrandHeader } from '@/widgets/BrandHeader';

type Panel = 'password' | 'delete';

/** Administración de la cuenta; para entrar está la bienvenida. */
export function Account() {
  const { owner, expired, pending, profiles } = useProfiles();
  const { email } = useAccount();
  const { busy, error, setError, run } = useAction();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [done, setDone] = useState('');
  const close = useCallback(() => {
    setPanel(null);
  }, []);
  if (!accountsEnabled || !owner) return <Redirect href="/" />;

  const tvs = profiles.reduce((total, { tvs }) => total + tvs.length, 0);
  const warning = pending
    ? '\n\n' + t('Se perderán los cambios sin sincronizar.')
    : '';
  const state = expired
    ? t('Tu sesión caducó')
    : !email
      ? t('Sin conexión con tu cuenta')
      : pending
        ? t('Cambios por sincronizar')
        : t('Todo sincronizado');

  function show(next: Panel) {
    setError('');
    setDone('');
    setPanel(next);
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen ambient>
        <BrandHeader title={t('Cuenta')} onBack={() => router.dismissTo('/')} />
        <View style={styles.card}>
          <Avatar name={email ?? ''} />
          <View style={styles.identity}>
            <Text style={styles.email} numberOfLines={1}>
              {email ?? t('Tu cuenta')}
            </Text>
            <Text style={styles.detail}>{state}</Text>
          </View>
        </View>
        {expired ? (
          <GlowButton
            label={t('Iniciar sesión')}
            disabled={busy}
            onPress={() => {
              setEntry('login');
            }}
          />
        ) : (
          !email && (
            <GlowButton
              label={busy ? t('Un momento…') : t('Reintentar')}
              disabled={busy}
              onPress={() => void resumeAccount()}
            />
          )
        )}
        <View style={styles.group}>
          <Row
            label={t('Perfiles y teles')}
            detail={`${count(profiles.length, t('perfil'), t('perfiles'))} · ${count(tvs, t('tele'), t('teles'))}`}
            onPress={() => {
              router.navigate('/profiles');
            }}
          />
          {email && (
            <Row
              label={t('Cambiar contraseña')}
              onPress={() => {
                show('password');
              }}
            />
          )}
          <Row
            label={t('Cerrar sesión')}
            disabled={busy}
            onPress={() => {
              confirm(
                t('¿Cerrar sesión?'),
                t('Los perfiles de la cuenta se quitarán del teléfono.') +
                  warning,
                t('Cerrar sesión'),
                () => void run(signOut),
              );
            }}
          />
        </View>
        {email && (
          <View style={styles.group}>
            <Row
              label={t('Eliminar cuenta')}
              danger
              onPress={() => {
                show('delete');
              }}
            />
          </View>
        )}
        {done && (
          <Text accessibilityLiveRegion="polite" style={styles.detail}>
            {done}
          </Text>
        )}
        {!panel && <Status busy={false} error={error} />}
      </Screen>
      <BottomDrawer open={panel !== null} onClose={close}>
        {panel === 'password' && (
          <PasswordPanel
            busy={busy}
            error={error}
            onSubmit={(current, next) =>
              void run(async () => {
                await changePassword(current, next);
                setPanel(null);
                setDone(
                  t(
                    'Contraseña cambiada. Se cerró la sesión en tus otros teléfonos.',
                  ),
                );
              })
            }
          />
        )}
        {panel === 'delete' && (
          <DeletePanel
            busy={busy}
            error={error}
            onSubmit={(password) => {
              confirm(
                t('¿Eliminar cuenta?'),
                t('Esto no se puede deshacer.') + warning,
                t('Eliminar cuenta'),
                () => void run(() => deleteAccount(password)),
              );
            }}
          />
        )}
      </BottomDrawer>
    </View>
  );
}

function Row({
  label,
  detail,
  danger = false,
  disabled = false,
  onPress,
}: {
  label: string;
  detail?: string;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: glow.fieldActive },
      ]}
    >
      <View style={styles.identity}>
        <Text style={[styles.label, danger && { color: colors.danger }]}>
          {label}
        </Text>
        {detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

interface PanelProps {
  busy: boolean;
  error: string;
}

function PasswordPanel({
  busy,
  error,
  onSubmit,
}: PanelProps & { onSubmit: (current: string, next: string) => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  return (
    <>
      <Text accessibilityRole="header" style={formStyles.title}>
        {t('Cambiar contraseña')}
      </Text>
      <Field
        label={t('Contraseña actual')}
        value={current}
        onChangeText={setCurrent}
        secureTextEntry
        textContentType="password"
        autoComplete="current-password"
        editable={!busy}
      />
      <Field
        label={t('Nueva contraseña (mínimo 8 caracteres)')}
        value={next}
        onChangeText={setNext}
        secureTextEntry
        textContentType="newPassword"
        autoComplete="new-password"
        editable={!busy}
      />
      <Status busy={false} error={error} />
      <GlowButton
        label={busy ? t('Un momento…') : t('Guardar')}
        disabled={busy || !current || next.length < 8}
        onPress={() => {
          onSubmit(current, next);
        }}
      />
    </>
  );
}

function DeletePanel({
  busy,
  error,
  onSubmit,
}: PanelProps & { onSubmit: (password: string) => void }) {
  const [password, setPassword] = useState('');
  return (
    <>
      <Text accessibilityRole="header" style={formStyles.title}>
        {t('Eliminar cuenta')}
      </Text>
      <Text style={styles.detail}>
        {t(
          'Tu cuenta y todos sus perfiles se borrarán para siempre. Escribe tu contraseña para continuar.',
        )}
      </Text>
      <Field
        label={t('Contraseña')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        textContentType="password"
        autoComplete="current-password"
        editable={!busy}
      />
      <Status busy={false} error={error} />
      <GlowButton
        danger
        label={busy ? t('Un momento…') : t('Eliminar cuenta')}
        disabled={busy || !password}
        onPress={() => {
          onSubmit(password);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 20,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundImage: glow.card,
  },
  identity: { flex: 1, gap: 3 },
  email: { color: colors.text, fontSize: 18, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  group: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: glow.field,
    overflow: 'hidden',
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  label: { color: colors.text, fontSize: 17, fontWeight: '600' },
  chevron: { color: glow.label, fontSize: 26, lineHeight: 28 },
});
