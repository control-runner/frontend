import { t } from '@/shared/i18n';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { glow } from '@/shared/theme';
import { dragCloses, dragStarts } from './slide';

/**
 * Cajón inferior: se cierra deslizándolo hacia abajo desde cualquier parte,
 * tocando fuera o con Atrás en Android. El contenido sigue montado al cerrarlo, para no perder lo
 * escrito si se cierra mientras se busca el código en el correo.
 */
export function BottomDrawer({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const [y] = useState(() => new Animated.Value(height));
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  const scrolled = useRef(0);

  useEffect(() => {
    Animated.spring(y, {
      toValue: open ? 0 : height,
      bounciness: 0,
      speed: 14,
      useNativeDriver: true,
    }).start();
    if (!open) {
      Keyboard.dismiss();
      return;
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => {
      back.remove();
    };
  }, [open, height, onClose, y]);

  const responder = useMemo(() => {
    const reopen = () => {
      Animated.spring(y, {
        toValue: 0,
        bounciness: 0,
        useNativeDriver: true,
      }).start();
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
        dragStarts(dx, dy, scrolled.current),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, { dy }) => {
        y.setValue(Math.max(0, dy));
      },
      onPanResponderRelease: (_, { dy, vy }) => {
        if (dragCloses(dy, vy)) onClose();
        else reopen();
      },
      onPanResponderTerminate: reopen,
    });
  }, [onClose, y]);

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityViewIsModal={open}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'yes' : 'no-hide-descendants'}
    >
      <Animated.View
        style={[
          styles.backdrop,
          {
            opacity: y.interpolate({
              inputRange: [0, height],
              outputRange: [1, 0],
              extrapolate: 'clamp',
            }),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Cerrar')}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <KeyboardAvoidingView
        behavior="padding"
        pointerEvents="box-none"
        style={[styles.dock, { paddingTop: top + 24 }]}
      >
        <Animated.View
          style={[styles.sheet, { transform: [{ translateY: y }] }]}
          onAccessibilityEscape={onClose}
          {...responder.panHandlers}
        >
          <View style={styles.grip}>
            <View style={styles.bar} />
          </View>
          <ScrollView
            bounces={false}
            scrollEnabled={content > viewport + 1}
            scrollEventThrottle={16}
            onScroll={({ nativeEvent }) => {
              scrolled.current = nativeEvent.contentOffset.y;
            }}
            onLayout={({ nativeEvent }) => {
              setViewport(nativeEvent.layout.height);
            }}
            onContentSizeChange={(_, size) => {
              setContent(size);
            }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.content,
              { paddingBottom: bottom + 16 },
            ]}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(3, 1, 10, 0.45)',
  },
  dock: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    flexShrink: 1,
    backgroundImage: glow.sheet,
    backgroundColor: '#0C0719',
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: glow.border,
    boxShadow: '0 -12px 48px rgba(109, 40, 217, 0.35)',
  },
  grip: { height: 36, alignItems: 'center', justifyContent: 'center' },
  bar: { width: 44, height: 5, borderRadius: 3, backgroundColor: glow.border },
  content: { paddingHorizontal: 24, paddingTop: 6, gap: 14 },
});
