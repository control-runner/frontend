import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Animated, PanResponder, StyleSheet, Text, View } from 'react-native';
import { colors, glow } from '@/shared/theme';
import { slideCompletes } from './slide';

const KNOB = 56;
const GAP = 5;
const BORDER = 1;

/** Botón que se activa al deslizarlo a la derecha; también responde al toque. */
export function SlideButton({
  label,
  onComplete,
}: {
  label: string;
  onComplete: () => void;
}) {
  const [width, setWidth] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  const max = Math.max(0, width - KNOB - (GAP + BORDER) * 2);

  const responder = useMemo(() => {
    const settle = (toValue: number, done?: () => void) => {
      Animated.spring(x, {
        toValue,
        bounciness: 0,
        speed: 20,
        useNativeDriver: true,
      }).start(done);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, { dx }) => {
        x.setValue(Math.min(max, Math.max(0, dx)));
      },
      onPanResponderRelease: (_, { dx }) => {
        if (!slideCompletes(dx, max)) {
          settle(0);
          return;
        }
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
          () => undefined,
        );
        onComplete();
        settle(max, () => {
          settle(0);
        });
      },
      onPanResponderTerminate: () => {
        settle(0);
      },
    });
  }, [max, onComplete, x]);

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={onComplete}
      onAccessibilityTap={onComplete}
      onLayout={({ nativeEvent }) => {
        setWidth(nativeEvent.layout.width);
      }}
      style={styles.track}
      {...responder.panHandlers}
    >
      <Animated.Text
        style={[
          styles.label,
          {
            opacity: x.interpolate({
              inputRange: [0, Math.max(1, max * 0.6)],
              outputRange: [1, 0],
              extrapolate: 'clamp',
            }),
          },
        ]}
      >
        {label}
      </Animated.Text>
      <Animated.View style={[styles.knob, { transform: [{ translateX: x }] }]}>
        <Text style={styles.arrow}>›</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: KNOB + (GAP + BORDER) * 2,
    borderRadius: KNOB,
    padding: GAP,
    justifyContent: 'center',
    backgroundColor: glow.fieldActive,
    borderWidth: BORDER,
    borderColor: glow.border,
  },
  label: {
    position: 'absolute',
    left: KNOB,
    right: 20,
    textAlign: 'center',
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundImage: glow.button,
    boxShadow: '0 0 22px rgba(147, 51, 234, 0.6)',
  },
  arrow: {
    color: colors.text,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: '600',
  },
});
