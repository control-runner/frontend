import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, glow } from './theme';

/** Medidas de la columna de contenido, para lo que se calcula a su ancho. */
export const CONTENT = { maxWidth: 480, padding: 18 };

export function Screen({
  children,
  ambient = false,
}: {
  children: ReactNode;
  ambient?: boolean;
}) {
  return (
    <SafeAreaView
      style={[styles.screen, ambient && { backgroundImage: glow.ambient }]}
    >
      <ScrollView
        automaticallyAdjustKeyboardInsets
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Action({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        (disabled || pressed) && { opacity: 0.65 },
      ]}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

export function Notice({ message }: { message: string }) {
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLabel={message}
      accessibilityLiveRegion="polite"
      style={styles.notice}
    >
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: CONTENT.maxWidth,
    alignSelf: 'center',
    paddingHorizontal: CONTENT.padding,
    paddingVertical: 12,
    gap: 16,
  },
  action: {
    minWidth: 48,
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: glow.field,
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  notice: { fontSize: 16, lineHeight: 23, color: colors.danger },
});
