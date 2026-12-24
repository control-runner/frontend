import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, glow } from './theme';

export function Avatar({ name, size = 60 }: { name: string; size?: number }) {
  return (
    <View
      style={[styles.avatar, { width: size, height: size, borderRadius: size }]}
    >
      <Text style={[styles.initial, { fontSize: size * 0.43 }]}>
        {(Array.from(name.trim())[0] ?? '·').toUpperCase()}
      </Text>
    </View>
  );
}

/** Fila táctil con ícono o avatar opcional; `trailing` sustituye a la flecha. */
export function OptionRow({
  label,
  detail,
  leading,
  trailing,
  danger = false,
  onPress,
}: {
  label: string;
  detail?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: glow.fieldActive },
      ]}
    >
      {leading}
      <View style={styles.info}>
        <Text
          numberOfLines={1}
          style={[styles.label, danger && { color: colors.danger }]}
        >
          {label}
        </Text>
        {detail && (
          <Text numberOfLines={2} style={styles.detail}>
            {detail}
          </Text>
        )}
      </View>
      {trailing ?? (
        <Text style={[styles.arrow, danger && { color: colors.danger }]}>
          ›
        </Text>
      )}
    </Pressable>
  );
}

export const count = (total: number, one: string, many: string) =>
  `${total} ${total === 1 ? one : many}`;

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundImage: glow.button,
    boxShadow: glow.shadow,
  },
  initial: { color: colors.text, fontWeight: '800' },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: glow.field,
  },
  info: { flex: 1, gap: 3 },
  label: { color: colors.text, fontSize: 17, fontWeight: '600' },
  detail: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  arrow: { color: glow.label, fontSize: 26, lineHeight: 28 },
});
