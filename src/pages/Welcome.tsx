import { t } from '@/shared/i18n';
import { useCallback, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useProfiles } from '@/entities/profile/profiles';
import { setEntry, useEntry } from '@/features/account/entry';
import { useLanguage } from '@/shared/language';
import { colors } from '@/shared/theme';
import { AuthForm } from '@/widgets/AuthForm';
import { BottomDrawer } from '@/widgets/BottomDrawer';
import { LanguageButton } from '@/widgets/LanguageButton';
import { SlideButton } from '@/widgets/SlideButton';
import { ARTWORK, artworkTop } from './artwork';
import background from '../../assets/welcome.png';

/** Primera pantalla: al entrar o seguir sin cuenta, `_layout` abre la app. */
export function Welcome() {
  useLanguage();
  const { width } = useWindowDimensions();
  const { owner } = useProfiles();
  const [open, setOpen] = useState(useEntry() === 'login');
  const [space, setSpace] = useState<{ y: number; height: number }>();
  const show = useCallback(() => {
    setOpen(true);
  }, []);
  const hide = useCallback(() => {
    setOpen(false);
  }, []);

  return (
    <View style={styles.screen}>
      {space && (
        <Image
          source={background}
          accessible={false}
          style={[styles.image, { top: artworkTop(width, space) }]}
        />
      )}
      <SafeAreaView
        style={styles.content}
        accessibilityElementsHidden={open}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
      >
        <View style={styles.language}>
          <LanguageButton />
        </View>
        <View
          style={{ flex: 1 }}
          onLayout={({ nativeEvent }) => {
            setSpace(nativeEvent.layout);
          }}
        />
        <Text accessibilityRole="header" style={styles.title}>
          {t('Tu tele,\nen tu mano')}
        </Text>
        <Text style={styles.detail}>
          {t(
            'Controla tus teles por Wi-Fi y lleva tus perfiles a cualquier teléfono.',
          )}
        </Text>
        <SlideButton label={t('Desliza para entrar')} onComplete={show} />
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setEntry(owner ? 'start' : 'guest');
          }}
          style={({ pressed }) => [styles.guest, pressed && { opacity: 0.65 }]}
        >
          <Text style={styles.guestLabel}>
            {owner ? t('Volver a la app') : t('Continuar sin cuenta')}
          </Text>
        </Pressable>
      </SafeAreaView>
      <BottomDrawer open={open} onClose={hide}>
        <AuthForm />
      </BottomDrawer>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#01000B', overflow: 'hidden' },
  image: {
    position: 'absolute',
    width: '100%',
    height: undefined,
    aspectRatio: ARTWORK.width / ARTWORK.height,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingBottom: 8,
    gap: 16,
  },
  language: { alignItems: 'flex-end', paddingTop: 8 },
  title: {
    color: colors.text,
    fontSize: 42,
    lineHeight: 47,
    fontWeight: '800',
    letterSpacing: -1,
  },
  detail: {
    color: colors.muted,
    fontSize: 17,
    lineHeight: 25,
    marginBottom: 16,
  },
  guest: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  guestLabel: { color: colors.muted, fontSize: 16, fontWeight: '600' },
});
