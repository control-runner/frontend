import { t } from '@/shared/i18n';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TVDevice } from '@/entities/tv/domain/tv';
import type { RemoteState } from '@/features/send-command/remoteSession';
import { OptionRow } from '@/shared/rows';
import { colors, glow } from '@/shared/theme';
import { styles as formStyles } from './accountForm';
import { Chevron, TvIcon } from './icons';

export function DeviceQuickSwitcher({
  tv,
  status,
  open,
  onPress,
}: {
  tv: TVDevice;
  status: RemoteState['status'];
  open: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('Cambiar TV')}. ${tv.name}, ${tv.host}. ${t(status)}`}
      accessibilityState={{ expanded: open }}
      accessibilityLiveRegion="polite"
      onPress={onPress}
      style={({ pressed }) => [
        styles.pill,
        pressed && { backgroundColor: glow.fieldActive },
      ]}
    >
      <View style={styles.name}>
        <Text numberOfLines={1} style={styles.title}>
          {tv.name}
        </Text>
        <View style={styles.state}>
          <View
            style={[
              styles.dot,
              status === 'Conectada' && { backgroundColor: glow.connected },
              (status === 'Conectando' || status === 'Encendiendo') && {
                backgroundColor: colors.accent,
              },
            ]}
          />
          <Text style={styles.status}>{t(status)}</Text>
        </View>
      </View>
      <View style={{ marginTop: -6 }}>
        <Chevron to="down" color={glow.label} size={10} />
      </View>
    </Pressable>
  );
}

export function TvSwitcherList({
  tv,
  tvs,
  onSelect,
  onManage,
}: {
  tv: TVDevice;
  tvs: TVDevice[];
  onSelect: (tv: TVDevice) => void;
  onManage: () => void;
}) {
  return (
    <>
      <Text accessibilityRole="header" style={formStyles.title}>
        {t('Cambiar tele')}
      </Text>
      {tvs.map((device) => (
        <OptionRow
          key={device.id}
          leading={<TvIcon color={colors.accent} size={24} />}
          label={device.name}
          detail={device.id === tv.id ? t('En uso') : device.host}
          onPress={() => {
            onSelect(device);
          }}
        />
      ))}
      <OptionRow label={t('Administrar o agregar teles')} onPress={onManage} />
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    minHeight: 60,
    paddingHorizontal: 20,
    paddingVertical: 9,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: glow.field,
  },
  name: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  state: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  status: { fontSize: 14, color: colors.muted },
});
