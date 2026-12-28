import { t } from './i18n';
import { useRef, useState, type ComponentRef } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { colors, glow } from './theme';

export function Field({
  label,
  secureTextEntry,
  ...props
}: Omit<TextInputProps, 'style' | 'onFocus' | 'onBlur'> & { label: string }) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);

  return (
    <Pressable
      accessible={false}
      onPress={() => input.current?.focus()}
      style={[styles.field, focused && styles.active]}
    >
      <View style={styles.body}>
        <Text style={[styles.label, focused && { color: colors.accent }]}>
          {label}
        </Text>
        <TextInput
          ref={input}
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          selectionColor={colors.accent}
          keyboardAppearance="dark"
          rejectResponderTermination={false}
          secureTextEntry={secureTextEntry && !visible}
          onFocus={() => {
            setFocused(true);
          }}
          onBlur={() => {
            setFocused(false);
          }}
          style={styles.input}
          {...props}
        />
      </View>
      {secureTextEntry && (
        <LinkButton
          label={visible ? t('Ocultar') : t('Ver')}
          accessibilityLabel={
            visible ? t('Ocultar contraseña') : t('Mostrar contraseña')
          }
          onPress={() => {
            setVisible(!visible);
          }}
        />
      )}
    </Pressable>
  );
}

export function CodeField({
  value,
  onChangeText,
  editable,
  length = 6,
  letters = false,
  label,
}: {
  value: string;
  onChangeText: (code: string) => void;
  editable: boolean;
  length?: number;
  letters?: boolean;
  label?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.code}>
      {Array.from({ length }, (_, i) => (
        <View
          key={i}
          style={[
            styles.digit,
            focused &&
              i === Math.min(value.length, length - 1) &&
              styles.active,
          ]}
        >
          <Text style={styles.number}>{value[i] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        accessibilityLabel={label ?? t('Código de 6 dígitos')}
        value={value}
        onChangeText={(text) => {
          onChangeText(
            text
              .replace(letters ? /[^\da-f]/gi : /\D/g, '')
              .toUpperCase()
              .slice(0, length),
          );
        }}
        editable={editable}
        keyboardType={letters ? 'ascii-capable' : 'number-pad'}
        autoCapitalize="characters"
        autoCorrect={false}
        keyboardAppearance="dark"
        rejectResponderTermination={false}
        textContentType={label ? 'none' : 'oneTimeCode'}
        autoComplete={label ? 'off' : 'one-time-code'}
        caretHidden
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        style={styles.hidden}
      />
    </View>
  );
}

export function GlowButton({
  label,
  onPress,
  disabled = false,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        disabled ? styles.off : danger ? styles.danger : styles.lit,
        pressed && { transform: [{ scale: 0.98 }] },
      ]}
    >
      <Text style={[styles.buttonLabel, disabled && { color: glow.label }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function LinkButton({
  label,
  hint,
  accessibilityLabel = label,
  onPress,
  disabled = false,
}: {
  label: string;
  hint?: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.link,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={styles.hint}>
        {hint && `${hint} `}
        <Text style={styles.linkLabel}>{label}</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: glow.field,
  },
  active: {
    borderColor: colors.accent,
    backgroundColor: glow.fieldActive,
    boxShadow: '0 0 18px rgba(147, 51, 234, 0.35)',
  },
  body: { flex: 1, paddingVertical: 10, gap: 2 },
  label: { color: glow.label, fontSize: 13, fontWeight: '500' },
  input: { color: colors.text, fontSize: 18, padding: 0, minHeight: 26 },
  code: { flexDirection: 'row', gap: 8 },
  digit: {
    flex: 1,
    height: 62,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: glow.field,
  },
  number: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  hidden: { ...StyleSheet.absoluteFill, color: 'transparent', opacity: 0.02 },
  button: {
    minHeight: 60,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 30,
  },
  lit: { backgroundImage: glow.button, boxShadow: glow.shadow },
  danger: { backgroundImage: glow.danger },
  off: { backgroundColor: glow.fieldActive },
  buttonLabel: { color: colors.text, fontSize: 18, fontWeight: '700' },
  link: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  hint: { color: colors.muted, fontSize: 16 },
  linkLabel: { color: colors.accent, fontWeight: '700' },
});
