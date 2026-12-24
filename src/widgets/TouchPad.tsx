import { t, type Phrase } from '@/shared/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';
import { createSwipe } from '@/features/send-command/swipe';
import { glow } from '@/shared/theme';
import type { CommandProps } from './CommandButton';
import { padSize } from './remoteLayout';

const SPOT = 130;
const ACTIONS: { name: string; label: Phrase; command: RemoteCommand }[] = [
  { name: 'activate', label: 'Aceptar', command: 'ok' },
  { name: 'up', label: 'Arriba', command: 'up' },
  { name: 'down', label: 'Abajo', command: 'down' },
  { name: 'left', label: 'Izquierda', command: 'left' },
  { name: 'right', label: 'Derecha', command: 'right' },
];

/** Alternativa a la cruceta: deslizar mueve la selección y tocar es OK. */
export function TouchPad({ disabled, onCommand }: CommandProps) {
  const { width, height } = useWindowDimensions();
  const latest = useRef(onCommand);
  useEffect(() => {
    latest.current = onCommand;
  });
  const [spot] = useState(() => new Animated.ValueXY());
  const [light] = useState(() => new Animated.Value(0));

  const responder = useMemo(() => {
    const swipe = createSwipe((command) => {
      latest.current(command);
    });
    let origin = { x: 0, y: 0 };
    const fade = (toValue: number) => {
      Animated.timing(light, {
        toValue,
        duration: toValue ? 80 : 260,
        useNativeDriver: true,
      }).start();
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: ({ nativeEvent }) => {
        origin = {
          x: nativeEvent.locationX - SPOT / 2,
          y: nativeEvent.locationY - SPOT / 2,
        };
        spot.setValue(origin);
        fade(1);
        swipe.start();
      },
      onPanResponderMove: (_, { dx, dy }) => {
        spot.setValue({ x: origin.x + dx, y: origin.y + dy });
        swipe.move(dx, dy);
      },
      onPanResponderRelease: (_, { dx, dy }) => {
        fade(0);
        swipe.end(dx, dy);
      },
      onPanResponderTerminate: () => {
        fade(0);
      },
    });
  }, [disabled, light, spot]);

  return (
    <View
      accessible
      accessibilityLabel={t('Panel táctil')}
      accessibilityHint={t('Desliza para moverte y toca para aceptar')}
      accessibilityState={{ disabled }}
      accessibilityActions={ACTIONS.map(({ name, label }) => ({
        name,
        label: t(label),
      }))}
      onAccessibilityAction={({ nativeEvent }) => {
        const action = ACTIONS.find(
          ({ name }) => name === nativeEvent.actionName,
        );
        if (action && !disabled) onCommand(action.command);
      }}
      style={[
        styles.pad,
        { height: padSize(width, height) },
        disabled && { opacity: 0.4 },
      ]}
      {...responder.panHandlers}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.spot,
          { opacity: light, transform: spot.getTranslateTransform() },
        ]}
      />
      <Text pointerEvents="none" style={styles.hint}>
        {t('Desliza para moverte\nToca para OK')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 40,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundImage: glow.pad,
    boxShadow: glow.halo,
    overflow: 'hidden',
  },
  spot: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: SPOT,
    height: SPOT,
    backgroundImage: glow.spot,
  },
  hint: {
    color: glow.label,
    fontSize: 15,
    lineHeight: 24,
    fontWeight: '500',
    textAlign: 'center',
    opacity: 0.75,
  },
});
