import { t } from '@/shared/i18n';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useProfiles } from '@/entities/profile/profiles';
import { createRemote } from '@/entities/tv/adapters/tvRemotes';
import { tvWaker } from '@/entities/tv/adapters/tvWaker';
import type { TVDevice } from '@/entities/tv/domain/tv';
import {
  createRemoteSession,
  type RemoteState,
} from '@/features/send-command/remoteSession';
import { wakeMessage } from '@/features/send-command/errorMessage';
import { loadPadMode, savePadMode } from '@/features/send-command/padMode';
import { Action, Notice, Screen } from '@/shared/Screen';
import { colors, glow } from '@/shared/theme';
import { BottomDrawer } from '@/widgets/BottomDrawer';
import { BackButton, BrandHeader } from '@/widgets/BrandHeader';
import { CommandButton, type CommandProps } from '@/widgets/CommandButton';
import {
  DeviceQuickSwitcher,
  TvSwitcherList,
} from '@/widgets/DeviceQuickSwitcher';
import { DPadController } from '@/widgets/DPadController';
import { PadModeIcon } from '@/widgets/icons';
import { usePairingCode } from '@/widgets/PairingCode';
import { TouchPad } from '@/widgets/TouchPad';
import { VolumeChannelBar } from '@/widgets/VolumeChannelBar';

function useRemote({ id, host, brandId }: TVDevice) {
  const [state, setState] = useState<RemoteState>({ status: 'Conectando' });
  const session = useRef<ReturnType<typeof createRemoteSession> | null>(null);
  const focused = useIsFocused();
  const { ask, close: closeCode, drawer } = usePairingCode();

  useLayoutEffect(() => {
    if (!focused) return;
    const remote = createRemote(
      { brandId, host },
      {
        onCode: ask,
        onPrompt: () => {
          if (session.current !== current) return;
          setState({
            status: 'Conectando',
            error: t('Mira tu tele y acepta el aviso para conectarla.'),
          });
        },
      },
    );
    const current = createRemoteSession(
      remote,
      id,
      (next) => {
        if (next.status !== 'Conectando') closeCode();
        setState(next);
      },
      {
        ...tvWaker({ brandId, id, host }),
        help: () => wakeMessage(brandId),
      },
    );
    session.current = current;
    function activate(status: string | null | undefined) {
      if (status === 'active' || status == null) void current.connect();
      else current.suspend();
    }
    const listener = AppState.addEventListener('change', activate);
    activate(AppState.currentState);
    return () => {
      listener.remove();
      current.close();
      closeCode();
      session.current = null;
    };
  }, [focused, id, host, brandId, ask, closeCode]);

  function select(next: TVDevice) {
    if (next.id === id) return;
    session.current?.close();
    router.setParams({ id: next.id });
  }
  const keys: CommandProps = {
    disabled: state.status !== 'Conectada',
    onCommand: (command) => void session.current?.send(command),
  };
  const powerOn = () => void session.current?.powerOn();
  const off = state.status === 'Sin conexión';
  return {
    state,
    keys,
    powerKey: off ? { disabled: false, onCommand: powerOn } : keys,
    powerOn: off ? powerOn : undefined,
    select,
    retry: () => void session.current?.connect(),
    codeDrawer: drawer,
  };
}

function showDevices() {
  router.replace('/devices');
}

function Controls({ tv, tvs }: { tv: TVDevice; tvs: TVDevice[] }) {
  const { state, keys, powerKey, powerOn, select, retry, codeDrawer } =
    useRemote(tv);
  const [switching, setSwitching] = useState(false);
  const close = useCallback(() => {
    setSwitching(false);
  }, []);
  return (
    <View style={{ flex: 1 }}>
      <Screen ambient>
        <View style={styles.row}>
          <BackButton onPress={goHome} />
          <View style={{ flex: 1 }}>
            <DeviceQuickSwitcher
              tv={tv}
              status={state.status}
              open={switching}
              onPress={() => {
                setSwitching(true);
              }}
            />
          </View>
          <CommandButton command="power" {...powerKey} style={styles.power} />
        </View>
        {state.error && (
          <>
            <Notice message={state.error} />
            {powerOn && (
              <Action label={t('Encender la tele')} onPress={powerOn} />
            )}
            <Action label={t('Reintentar')} onPress={retry} />
          </>
        )}
        <View style={styles.controls}>
          <Pad {...keys} />
          <View style={[styles.row, { height: 68 }]}>
            <CommandButton command="back" caption={t('Atrás')} {...keys} />
            <CommandButton command="home" caption={t('Inicio')} {...keys} />
            <CommandButton
              command="options"
              caption={t('Opciones')}
              {...keys}
            />
          </View>
          <VolumeChannelBar channels={tv.brandId !== 'firetv'} {...keys} />
        </View>
      </Screen>
      <BottomDrawer open={switching} onClose={close}>
        <TvSwitcherList
          tv={tv}
          tvs={tvs}
          onSelect={(next) => {
            close();
            select(next);
          }}
          onManage={showDevices}
        />
      </BottomDrawer>
      {codeDrawer}
    </View>
  );
}

function Pad(keys: CommandProps) {
  const [mode, setMode] = useState(loadPadMode);
  const next = mode === 'cross' ? 'touch' : 'cross';
  return (
    <View>
      {mode === 'cross' ? <DPadController {...keys} /> : <TouchPad {...keys} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          next === 'touch' ? t('Usar panel táctil') : t('Usar cruceta')
        }
        onPress={() => {
          setMode(next);
          savePadMode(next);
        }}
        style={({ pressed }) => [
          styles.mode,
          mode === 'touch' && styles.modeInside,
          pressed && styles.modeOn,
        ]}
      >
        <PadModeIcon mode={next} color={glow.label} />
        <Text style={styles.modeLabel}>
          {next === 'touch' ? t('Táctil') : t('Cruceta')}
        </Text>
      </Pressable>
    </View>
  );
}

function goHome() {
  router.dismissTo('/');
}

export function RemoteControl() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { active } = useProfiles();
  const { tvs } = active;
  const tv = tvs.find((device) => device.id === id);
  if (tv)
    return (
      <Controls key={`${active.id}:${tv.id}:${tv.host}`} tv={tv} tvs={tvs} />
    );
  return (
    <Screen ambient>
      <BrandHeader title={t('Control')} onBack={goHome} />
      <Notice message={t('No se encontró la TV en el perfil activo.')} />
      <Action label={t('Mis TVs')} onPress={showDevices} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  mode: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 56,
    height: 56,
    gap: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundImage: glow.key,
  },
  modeInside: { right: 14, bottom: 14 },
  modeOn: { borderColor: colors.accent, boxShadow: glow.pressed },
  modeLabel: { color: glow.label, fontSize: 10, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  power: { flex: 0, width: 60, height: 60, borderRadius: 30 },
  controls: {
    flexGrow: 1,
    justifyContent: 'space-evenly',
    gap: 20,
    paddingBottom: 4,
  },
});
