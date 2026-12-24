import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '@/shared/i18n';
import { saveLanguage, useLanguage } from '@/shared/language';
import { colors, glow } from '@/shared/theme';

export function LanguageButton() {
  const language = useLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('Cambiar a inglés')}
      hitSlop={6}
      onPress={() => {
        saveLanguage(language === 'es' ? 'en' : 'es');
      }}
      style={({ pressed }) => [styles.pill, pressed && { opacity: 0.65 }]}
    >
      {(['es', 'en'] as const).map((option) => (
        <View
          key={option}
          style={[styles.option, option === language && styles.active]}
        >
          <Text
            style={[styles.label, option === language && styles.activeLabel]}
          >
            {option.toUpperCase()}
          </Text>
        </View>
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: glow.field,
  },
  option: {
    minWidth: 38,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
  },
  active: { backgroundImage: glow.button },
  label: { color: glow.label, fontSize: 14, fontWeight: '700' },
  activeLabel: { color: colors.text },
});
