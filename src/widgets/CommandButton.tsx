import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';
import { t, type Phrase } from '@/shared/i18n';
import { createRepeater } from '@/shared/repeat';
import { colors, glow } from '@/shared/theme';
import { commandIcons } from './icons';

export type CommandProps = {
  disabled: boolean;
  onCommand: (key: RemoteCommand) => void;
};

const labels: Record<RemoteCommand, Phrase> = {
  up: 'Arriba',
  down: 'Abajo',
  left: 'Izquierda',
  right: 'Derecha',
  ok: 'Aceptar',
  back: 'Volver en la TV',
  home: 'Inicio de la tele',
  options: 'Opciones',
  power: 'Encender o apagar',
  rewind: 'Retroceder',
  playPause: 'Reproducir o pausar',
  fastForward: 'Avanzar',
  volumeDown: 'Bajar volumen',
  volumeUp: 'Subir volumen',
  mute: 'Silenciar o activar el sonido',
  channelDown: 'Canal anterior',
  channelUp: 'Canal siguiente',
};
const REPEATS = new Set<RemoteCommand>([
  'up',
  'down',
  'left',
  'right',
  'volumeUp',
  'volumeDown',
  'channelUp',
  'channelDown',
]);

export function CommandButton({
  command,
  disabled,
  onCommand,
  caption,
  bare = false,
  style,
}: CommandProps & {
  command: RemoteCommand;
  caption?: string;
  bare?: boolean;
  style?: ViewStyle;
}) {
  const [repeater] = useState(createRepeater);
  const latest = useRef(onCommand);
  useEffect(() => {
    latest.current = onCommand;
  });
  useEffect(() => repeater.stop, [repeater, disabled]);
  const send = () => {
    latest.current(command);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(labels[command])}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={send}
      delayLongPress={350}
      onLongPress={
        REPEATS.has(command)
          ? () => {
              repeater.start(send);
            }
          : undefined
      }
      onPressOut={repeater.stop}
      style={({ pressed }) => [
        styles.key,
        !bare && styles.solid,
        pressed && (bare ? styles.bareOn : styles.on),
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {({ pressed }) => {
        const color = pressed ? colors.accent : colors.text;
        return (
          <>
            {command === 'ok' ? (
              <Text style={styles.ok}>OK</Text>
            ) : (
              commandIcons[command](command === 'power' ? colors.danger : color)
            )}
            {caption && (
              <Text numberOfLines={1} style={styles.caption}>
                {caption}
              </Text>
            )}
          </>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  key: {
    flex: 1,
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  solid: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundImage: glow.key,
  },
  on: {
    borderColor: colors.accent,
    boxShadow: glow.pressed,
    transform: [{ scale: 0.96 }],
  },
  bareOn: { transform: [{ scale: 0.88 }] },
  ok: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  caption: { color: glow.label, fontSize: 12, fontWeight: '600' },
});
