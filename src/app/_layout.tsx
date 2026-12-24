import { t } from '@/shared/i18n';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, AppState, Modal } from 'react-native';
import { profiles, useProfiles } from '@/entities/profile/profiles';
import {
  accountsEnabled,
  resumeAccount,
  retryOnEdit,
  useAccount,
} from '@/features/account/account';
import { needsWelcome, setEntry, useEntry } from '@/features/account/entry';
import '@/shared/language';
import { Action, Notice, Screen } from '@/shared/Screen';
import { colors } from '@/shared/theme';

function canReadProfiles() {
  try {
    profiles.getSnapshot();
    return true;
  } catch {
    return false;
  }
}

export default function Layout() {
  const [ready, setReady] = useState(canReadProfiles);
  if (!ready)
    return (
      <Screen>
        <Notice
          message={t(
            'No se pudieron leer los perfiles. Tus datos se conservaron.',
          )}
        />
        <Action
          label={t('Reintentar')}
          onPress={() => setReady(canReadProfiles())}
        />
      </Screen>
    );

  return (
    <>
      <StatusBar style="light" />
      {accountsEnabled && <AccountSync />}
      <Routes />
    </>
  );
}

function Routes() {
  const { owner } = useProfiles();
  const { email } = useAccount();
  const entry = useEntry();
  const welcome = needsWelcome({ accountsEnabled, owner, entry });
  useEffect(() => {
    if (email) setEntry('start');
  }, [email]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={welcome}>
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={!welcome}>
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="devices" />
        <Stack.Screen
          name="remote"
          options={{ fullScreenGestureEnabled: false }}
        />
        <Stack.Screen name="profiles" />
        <Stack.Screen name="account" />
      </Stack.Protected>
    </Stack>
  );
}

function AccountSync() {
  const { notice } = useProfiles();
  const { deleting } = useAccount();
  useEffect(() => {
    void resumeAccount();
    const unsubscribe = profiles.subscribe(retryOnEdit);
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void resumeAccount();
    });
    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, []);
  useEffect(() => {
    if (notice) {
      Alert.alert(t('Perfiles'), notice);
      profiles.clearNotice();
    }
  }, [notice]);
  return (
    <Modal visible={deleting} onRequestClose={() => {}}>
      <Screen>
        <Notice message={t('Eliminando la cuenta…')} />
      </Screen>
    </Modal>
  );
}
