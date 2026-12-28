import { t } from '@/shared/i18n';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { profiles, useProfiles } from '@/entities/profile/profiles';
import { BRANDS, type FoundTv, type TVDevice } from '@/entities/tv/domain/tv';
import { findTvs } from '@/features/discover-devices/findTvs';
import { pairTv } from '@/features/pair-tv/pairTv';
import { removeTv } from '@/features/remove-tv/removeTv';
import { saveDefaultTv } from '@/features/set-default-tv/saveDefaultTv';
import { errorMessage } from '@/features/send-command/errorMessage';
import { Field, GlowButton, LinkButton } from '@/shared/form';
import { OptionRow } from '@/shared/rows';
import { Notice, Screen } from '@/shared/Screen';
import { colors, glow } from '@/shared/theme';
import { styles as formStyles } from '@/widgets/accountForm';
import { BottomDrawer } from '@/widgets/BottomDrawer';
import { BrandHeader } from '@/widgets/BrandHeader';
import { MoreIcon, TvIcon } from '@/widgets/icons';
import { usePairingCode } from '@/widgets/PairingCode';
import { remoteRoute } from './devices';

type Panel = { kind: 'ip' } | { kind: 'tv'; tv: TVDevice };

function useDeviceList() {
  const { active } = useProfiles();
  const [error, setError] = useState('');
  const [ip, setIp] = useState('');
  const [busy, setBusy] = useState<'' | 'search' | 'add'>('');
  const [prompted, setPrompted] = useState(false);
  const [found, setFound] = useState<FoundTv[] | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const pending = useRef<AbortController | null>(null);
  const pairing = usePairingCode();
  const focused = useIsFocused();

  useLayoutEffect(() => {
    if (!focused) return;
    setBusy('');
    setError('');
    setIp('');
    setFound(null);
    setPanel(null);
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [focused, active.id]);

  async function start(
    kind: 'search' | 'add',
    action: (signal: AbortSignal) => Promise<() => void>,
  ) {
    if (
      !focused ||
      pending.current ||
      profiles.getSnapshot().active.id !== active.id
    )
      return;
    Keyboard.dismiss();
    const request = new AbortController();
    pending.current = request;
    setError('');
    setBusy(kind);
    setPrompted(false);
    try {
      const finish = await action(request.signal);
      if (!request.signal.aborted) finish();
    } catch (cause) {
      if (!request.signal.aborted) setError(errorMessage(cause));
    } finally {
      if (!request.signal.aborted) {
        pending.current = null;
        setBusy('');
      }
    }
  }

  const add = (host: string) =>
    start('add', async (signal) => {
      await pairTv(host, {
        signal,
        onPrompt: () => {
          if (!signal.aborted) setPrompted(true);
        },
        onCode: (request) => {
          setPanel(null);
          return pairing.ask(request);
        },
      }).finally(pairing.close);
      return () => {
        setIp('');
        setPanel(null);
      };
    });

  const search = () => {
    setFound(null);
    return start('search', async (signal) => {
      const tvs = await findTvs(signal);
      return () =>
        tvs
          ? setFound(tvs)
          : setError(t('Conecta el teléfono a la red Wi-Fi de tu TV.'));
    });
  };

  function change(action: () => void) {
    if (pending.current || profiles.getSnapshot().active.id !== active.id)
      return;
    try {
      action();
      setError('');
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  function confirmRemoval(tv: TVDevice) {
    Alert.alert(
      t('¿Eliminar TV?'),
      t('Se quitará {tv} de {profile}.', {
        tv: `${tv.name} (${tv.host})`,
        profile: active.name,
      }),
      [
        { text: t('Cancelar'), style: 'cancel' },
        {
          text: t('Eliminar'),
          style: 'destructive',
          onPress: () => change(() => removeTv(tv, active.id)),
        },
      ],
    );
  }

  const show = (next: Panel) => {
    setError('');
    setPanel(next);
  };
  const close = useCallback(() => {
    setPanel(null);
  }, []);

  return {
    codeDrawer: pairing.drawer,
    panel,
    show,
    close,
    tvs: active.tvs,
    error,
    ip,
    setIp,
    busy,
    status:
      busy !== 'add'
        ? ''
        : prompted
          ? t('Mira tu tele y acepta el aviso para conectarla.')
          : t('Conectando con tu tele…'),
    found: found?.filter(
      ({ id, host }) =>
        !active.tvs.some((tv) => tv.id === id && tv.host === host),
    ),
    foundAny: !!found?.length,
    add,
    search,
    change,
    confirmRemoval,
  };
}

export function DeviceList() {
  const list = useDeviceList();
  const { tvs, error, busy: task, found, foundAny, panel } = list;
  const busy = !!task;
  return (
    <View style={{ flex: 1 }}>
      <Screen ambient>
        <BrandHeader
          title={t('Mis TVs')}
          onBack={() => router.dismissTo('/')}
        />
        {tvs.map((tv) => (
          <TvCard
            key={tv.id}
            tv={tv}
            disabled={busy}
            onOpen={() => {
              router.replace(remoteRoute(tv));
            }}
            onMore={() => {
              list.show({ kind: 'tv', tv });
            }}
          />
        ))}
        {!tvs.length && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <TvIcon color={colors.text} size={52} />
            </View>
            <Text style={styles.name}>{t('Agrega tu primera tele')}</Text>
            <Text style={[styles.detail, { textAlign: 'center' }]}>
              {t('Enciéndela y conecta tu teléfono a la misma red Wi-Fi.')}
            </Text>
            <Text style={[styles.detail, { textAlign: 'center' }]}>
              {Object.values(BRANDS).join(' · ')}
            </Text>
          </View>
        )}
        {!!found?.length && (
          <View style={{ gap: 10 }}>
            <Text accessibilityRole="header" style={styles.section}>
              {t('Encontradas en tu Wi-Fi')}
            </Text>
            {found.map((tv) => (
              <Pressable
                key={tv.host}
                accessibilityRole="button"
                accessibilityLabel={`${t('Agregar')} ${tv.name}, ${tv.host}`}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => void list.add(tv.host)}
                style={({ pressed }) => [
                  styles.found,
                  pressed && styles.pressed,
                ]}
              >
                <TvIcon color={colors.accent} size={24} />
                <View style={styles.info}>
                  <Text numberOfLines={1} style={styles.foundName}>
                    {tv.name}
                  </Text>
                  <Text style={styles.detail}>
                    {BRANDS[tv.brandId]} · {tv.host}
                  </Text>
                </View>
                <Text style={styles.add}>{t('Agregar')}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {found?.length === 0 && (
          <Text accessibilityLiveRegion="polite" style={styles.detail}>
            {foundAny
              ? t('Ya agregaste todas las teles que encontramos.')
              : t(
                  'No encontramos ninguna tele compatible. Enciende la TV, usa la misma red Wi-Fi y acepta el permiso de red local. Luego busca otra vez.',
                )}
          </Text>
        )}
        {list.status && !panel && <Status text={list.status} />}
        {error && !panel && <Notice message={error} />}
        <View style={styles.actions}>
          <GlowButton
            label={
              task === 'search'
                ? t('Buscando en tu Wi-Fi…')
                : tvs.length
                  ? t('Buscar más teles')
                  : t('Buscar mi tele')
            }
            disabled={busy}
            onPress={() => void list.search()}
          />
          <LinkButton
            hint={t('¿No aparece?')}
            label={t('Agregar por IP')}
            disabled={busy}
            onPress={() => {
              list.show({ kind: 'ip' });
            }}
          />
        </View>
      </Screen>
      <BottomDrawer open={panel !== null} onClose={list.close}>
        {panel?.kind === 'ip' && (
          <>
            <Text accessibilityRole="header" style={formStyles.title}>
              {t('Agregar por IP')}
            </Text>
            <Text style={styles.detail}>
              {t(
                'En tu tele, abre la configuración de red y busca la dirección IP.',
              )}
            </Text>
            <Field
              label={t('Dirección IP')}
              value={list.ip}
              onChangeText={list.setIp}
              editable={!busy}
              keyboardType={
                Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'
              }
              placeholder="192.168.1.20"
              placeholderTextColor={colors.muted}
              returnKeyType="done"
              onSubmitEditing={() => void list.add(list.ip)}
            />
            {list.status && <Status text={list.status} />}
            {error && <Notice message={error} />}
            <GlowButton
              label={task === 'add' ? t('Un momento…') : t('Agregar TV')}
              disabled={busy || !list.ip.trim()}
              onPress={() => void list.add(list.ip)}
            />
          </>
        )}
        {panel?.kind === 'tv' && (
          <TvOptions
            tv={panel.tv}
            onDefault={() => {
              list.close();
              list.change(() => saveDefaultTv(panel.tv, !panel.tv.isDefault));
            }}
            onRemove={() => {
              list.close();
              list.confirmRemoval(panel.tv);
            }}
          />
        )}
      </BottomDrawer>
      {list.codeDrawer}
    </View>
  );
}

function Status({ text }: { text: string }) {
  return (
    <Text accessibilityLiveRegion="polite" style={styles.status}>
      {text}
    </Text>
  );
}

function TvCard({
  tv,
  disabled,
  onOpen,
  onMore,
}: {
  tv: TVDevice;
  disabled: boolean;
  onOpen: () => void;
  onMore: () => void;
}) {
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('Abrir control de')} ${tv.name}, ${tv.host}${tv.isDefault ? `, ${t('Predeterminada')}` : ''}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onOpen}
        style={({ pressed }) => [styles.open, pressed && { opacity: 0.65 }]}
      >
        <View style={styles.tvIcon}>
          <TvIcon color={colors.text} />
        </View>
        <View style={styles.info}>
          <Text numberOfLines={2} style={styles.name}>
            {tv.name}
          </Text>
          <Text style={styles.detail}>
            {tv.isDefault
              ? t('Predeterminada')
              : `${BRANDS[tv.brandId]} · ${tv.host}`}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('Opciones de')} ${tv.name}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onMore}
        style={({ pressed }) => [styles.more, pressed && styles.pressed]}
      >
        <MoreIcon color={glow.label} />
      </Pressable>
    </View>
  );
}

function TvOptions({
  tv,
  onDefault,
  onRemove,
}: {
  tv: TVDevice;
  onDefault: () => void;
  onRemove: () => void;
}) {
  return (
    <>
      <View style={{ gap: 4, marginBottom: 6 }}>
        <Text accessibilityRole="header" style={formStyles.title}>
          {tv.name}
        </Text>
        <Text style={styles.detail}>{tv.host}</Text>
      </View>
      <OptionRow
        label={
          tv.isDefault
            ? t('Quitar de predeterminada')
            : t('Usar como predeterminada')
        }
        detail={
          tv.isDefault
            ? t('En Inicio verás tu lista de teles')
            : t('En Inicio se abrirá directo su control')
        }
        onPress={onDefault}
      />
      <OptionRow label={t('Eliminar tele')} danger onPress={onRemove} />
    </>
  );
}

const styles = StyleSheet.create({
  status: { color: colors.text, fontSize: 16, lineHeight: 23 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundImage: glow.card,
  },
  open: {
    flex: 1,
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingLeft: 16,
    paddingVertical: 16,
  },
  tvIcon: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundImage: glow.button,
    boxShadow: glow.shadow,
  },
  info: { flex: 1, gap: 3 },
  name: { color: colors.text, fontSize: 19, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  more: {
    width: 48,
    height: 48,
    marginHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  pressed: { backgroundColor: glow.fieldActive },
  empty: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    width: 120,
    height: 120,
    marginBottom: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 60,
    backgroundImage: glow.pad,
    boxShadow: glow.halo,
  },
  section: { color: glow.label, fontSize: 14, fontWeight: '600' },
  found: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: glow.field,
  },
  foundName: { color: colors.text, fontSize: 17, fontWeight: '600' },
  add: { color: colors.accent, fontSize: 16, fontWeight: '700' },
  actions: { marginTop: 'auto', gap: 6, paddingTop: 12 },
});
