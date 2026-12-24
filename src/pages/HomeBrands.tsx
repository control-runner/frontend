import { t } from '@/shared/i18n';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useProfiles } from '@/entities/profile/profiles';
import type { Brand, TVDevice } from '@/entities/tv/domain/tv';
import { findDefaultTv } from '@/entities/tv/domain/tvRegistry';
import { accountsEnabled, useAccount } from '@/features/account/account';
import { setEntry } from '@/features/account/entry';
import { useLanguage } from '@/shared/language';
import { Avatar, count } from '@/shared/rows';
import { CONTENT, Screen } from '@/shared/Screen';
import { colors, glow } from '@/shared/theme';
import { commandIcons, TvIcon, UserIcon } from '@/widgets/icons';
import { LanguageButton } from '@/widgets/LanguageButton';
import { ARTWORK, artworkTop } from './artwork';
import { brandRoute, quickTvs, remoteRoute } from './devices';
import artwork from '../../assets/welcome.png';

const brands: Brand[] = [
  { id: 'roku', name: 'Roku', protocol: 'roku-ecp', port: 8060 },
];
const HERO = 280;

export function HomeBrands() {
  useLanguage();
  const { active, owner, expired } = useProfiles();
  const { email } = useAccount();
  const { tvs } = active;

  return (
    <Screen ambient>
      <View style={styles.identity}>
        <View style={styles.mark}>
          <View style={styles.dot} />
          <View style={styles.dash} />
        </View>
        <Text style={styles.name}>Control Runner</Text>
        <LanguageButton />
      </View>
      <Text accessibilityRole="header" style={styles.heading}>
        {t('¿Qué vemos hoy?')}
      </Text>
      {brands.map((brand) => (
        <BrandCard key={brand.id} brand={brand} tvs={tvs} />
      ))}
      <View style={styles.grid}>
        {quickTvs(tvs).map((tv) => (
          <Tile
            key={tv.id}
            icon={<TvIcon color={colors.accent} />}
            label={tv.name}
            detail={t('Abrir control')}
            onPress={() => {
              router.navigate(remoteRoute(tv));
            }}
          />
        ))}
        {tvs.length > 0 && (
          <Tile
            icon={commandIcons.volumeUp(colors.accent)}
            label={t('Mis TVs')}
            detail={t('Agregar o editar')}
            onPress={() => {
              router.navigate('/devices');
            }}
          />
        )}
        <Tile
          icon={<Avatar name={active.name} size={30} />}
          label={active.name}
          detail={t('Cambiar perfil')}
          onPress={() => {
            router.navigate('/profiles');
          }}
        />
        {accountsEnabled && (
          <Tile
            icon={<UserIcon color={colors.accent} />}
            label={owner ? t('Cuenta') : t('Iniciar sesión')}
            detail={
              !owner
                ? t('O crea tu cuenta')
                : expired
                  ? t('Tu sesión caducó')
                  : (email ?? t('Sin conexión'))
            }
            onPress={() => {
              if (owner) router.navigate('/account');
              else setEntry('login');
            }}
          />
        )}
      </View>
    </Screen>
  );
}

function BrandCard({ brand, tvs }: { brand: Brand; tvs: TVDevice[] }) {
  const { width } = useWindowDimensions();
  const own = tvs.filter((tv) => tv.brandId === brand.id);
  const main = findDefaultTv(own, brand.id);
  const title =
    main?.name ?? (own.length ? t('Elige tu tele') : t('Agrega tu tele'));
  const detail = main
    ? t('Predeterminada')
    : own.length
      ? count(own.length, t('tele guardada'), t('teles guardadas'))
      : t('La buscamos en tu Wi-Fi');
  const cardWidth = Math.min(width, CONTENT.maxWidth) - CONTENT.padding * 2;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${brand.name}. ${title}, ${detail}`}
      onPress={() => {
        router.navigate(brandRoute(tvs, brand.id));
      }}
      style={({ pressed }) => [
        styles.card,
        pressed && { transform: [{ scale: 0.98 }] },
      ]}
    >
      <View style={styles.clip}>
        <Image
          source={artwork}
          accessible={false}
          style={[
            styles.artwork,
            { top: artworkTop(cardWidth, { y: 0, height: HERO * 0.93 }) },
          ]}
        />
        <View style={styles.shade} />
        <Text style={styles.brand}>{brand.name}</Text>
        <View style={styles.footer}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={1} style={styles.title}>
              {title}
            </Text>
            <Text style={styles.detail}>{detail}</Text>
          </View>
          <View style={styles.open}>
            <Text style={styles.openLabel}>
              {main ? t('Abrir') : own.length ? t('Ver') : t('Buscar')}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function Tile({
  icon,
  label,
  detail,
  onPress,
}: {
  icon: ReactNode;
  label: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        pressed && { borderColor: colors.accent, boxShadow: glow.pressed },
      ]}
    >
      <View style={styles.tileIcon}>{icon}</View>
      <View style={{ gap: 2 }}>
        <Text numberOfLines={1} style={styles.label}>
          {label}
        </Text>
        <Text numberOfLines={1} style={styles.detail}>
          {detail}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 48 },
  mark: {
    backgroundImage: glow.button,
    boxShadow: glow.shadow,
    width: 21,
    height: 33,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'space-evenly',
    transform: [{ rotate: '16deg' }],
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 3,
    borderColor: colors.text,
  },
  dash: {
    width: 8,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.text,
  },
  name: {
    flex: 1,
    color: colors.text,
    fontWeight: '700',
    fontSize: 18,
    letterSpacing: -0.4,
  },
  heading: {
    color: colors.text,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  card: { height: HERO, borderRadius: 34, boxShadow: glow.halo },
  clip: {
    flex: 1,
    justifyContent: 'space-between',
    borderRadius: 34,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: '#04020D',
    overflow: 'hidden',
  },
  artwork: {
    position: 'absolute',
    width: '100%',
    height: undefined,
    aspectRatio: ARTWORK.width / ARTWORK.height,
  },
  shade: { ...StyleSheet.absoluteFill, backgroundImage: glow.shade },
  brand: {
    alignSelf: 'flex-end',
    margin: 20,
    color: colors.text,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingBottom: 18,
  },
  title: {
    color: colors.text,
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  open: {
    minHeight: 46,
    paddingHorizontal: 22,
    justifyContent: 'center',
    borderRadius: 23,
    backgroundImage: glow.button,
    boxShadow: glow.shadow,
  },
  openLabel: { color: colors.text, fontSize: 16, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    flexGrow: 1,
    flexBasis: '46%',
    height: 116,
    padding: 16,
    justifyContent: 'space-between',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundImage: glow.key,
  },
  tileIcon: { height: 30, alignItems: 'flex-start', justifyContent: 'center' },
  label: { color: colors.text, fontSize: 17, fontWeight: '700' },
  detail: { color: glow.label, fontSize: 14, fontWeight: '500' },
});
