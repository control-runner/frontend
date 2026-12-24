import { t } from '@/shared/i18n';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, glow } from '@/shared/theme';

export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Volver')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.back,
        pressed && { backgroundColor: glow.fieldActive },
      ]}
    >
      <View style={styles.arrow} />
    </Pressable>
  );
}

export function BrandHeader({
  title,
  brand,
  onBack,
}: {
  title: string;
  brand?: string;
  onBack: () => void;
}) {
  return (
    <View style={styles.header}>
      <BackButton onPress={onBack} />
      <Text
        accessibilityRole="header"
        accessibilityLabel={title}
        style={styles.title}
      >
        {title}
      </Text>
      {brand && <Text style={styles.brand}>{brand}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  back: {
    width: 48,
    height: 48,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glow.field,
    borderWidth: 1,
    borderColor: glow.border,
    borderRadius: 24,
  },
  arrow: {
    width: 12,
    height: 12,
    marginLeft: 5,
    borderLeftWidth: 2,
    borderTopWidth: 2,
    borderColor: colors.text,
    transform: [{ rotate: '-45deg' }],
  },
  title: { flex: 1, fontSize: 21, fontWeight: '700', color: colors.text },
  brand: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.8,
    color: colors.accent,
  },
});
