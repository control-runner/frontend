import { t } from '@/shared/i18n';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import type { LocalProfile } from '@/entities/profile/profile';
import { profiles, useProfiles } from '@/entities/profile/profiles';
import { ProfileValidationError } from '@/entities/profile/store';
import { Field, GlowButton } from '@/shared/form';
import { Avatar, count, OptionRow } from '@/shared/rows';
import { Notice, Screen } from '@/shared/Screen';
import { colors, glow } from '@/shared/theme';
import { styles as formStyles } from '@/widgets/accountForm';
import { BottomDrawer } from '@/widgets/BottomDrawer';
import { BrandHeader } from '@/widgets/BrandHeader';
import { MoreIcon } from '@/widgets/icons';

export function Profiles() {
  const { active, profiles: list } = useProfiles();
  const [panel, setPanel] = useState<'create' | { id: string } | null>(null);
  const [error, setError] = useState('');
  const close = useCallback(() => {
    setPanel(null);
  }, []);
  const edited =
    panel && panel !== 'create'
      ? list.find((profile) => profile.id === panel.id)
      : undefined;
  const open = panel === 'create' || !!edited;

  function show(next: 'create' | { id: string }) {
    setError('');
    setPanel(next);
  }

  function change(action: () => void) {
    try {
      action();
      setError('');
      setPanel(null);
    } catch (cause) {
      setError(
        cause instanceof ProfileValidationError
          ? cause.message
          : t('No se pudieron guardar los cambios del perfil.'),
      );
    }
  }

  function confirmRemoval({ id, name }: LocalProfile) {
    Alert.alert(
      t('¿Eliminar perfil?'),
      t('Se eliminarán el perfil {profile} y todas sus teles.', {
        profile: name,
      }),
      [
        { text: t('Cancelar'), style: 'cancel' },
        {
          text: t('Eliminar'),
          style: 'destructive',
          onPress: () => {
            change(() => {
              profiles.remove(id);
            });
          },
        },
      ],
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Screen ambient>
        <BrandHeader
          title={t('Perfiles')}
          onBack={() => router.dismissTo('/')}
        />
        <Text style={styles.detail}>
          {t('Cada perfil guarda sus propias teles y su predeterminada.')}
        </Text>
        <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
          {list.map((profile) => (
            <ProfileCard
              key={profile.id}
              profile={profile}
              selected={profile.id === active.id}
              onSelect={() => {
                change(() => {
                  profiles.select(profile.id);
                });
              }}
              onMore={() => {
                show({ id: profile.id });
              }}
            />
          ))}
        </View>
        {error && !open && <Notice message={error} />}
        <View style={styles.action}>
          <GlowButton
            label={t('Nuevo perfil')}
            onPress={() => {
              show('create');
            }}
          />
        </View>
      </Screen>
      <BottomDrawer open={open} onClose={close}>
        {panel === 'create' && (
          <NamePanel
            title={t('Nuevo perfil')}
            submit={t('Crear perfil')}
            error={error}
            onSubmit={(name) => {
              change(() => {
                profiles.create(name);
              });
            }}
          />
        )}
        {edited && (
          <>
            <NamePanel
              key={edited.id}
              title={edited.name}
              submit={t('Guardar nombre')}
              initial={edited.name}
              error={error}
              onSubmit={(name) => {
                change(() => {
                  profiles.rename(edited.id, name);
                });
              }}
            />
            {list.length > 1 && (
              <OptionRow
                danger
                label={t('Eliminar perfil')}
                onPress={() => {
                  confirmRemoval(edited);
                }}
              />
            )}
          </>
        )}
      </BottomDrawer>
    </View>
  );
}

function ProfileCard({
  profile: { name, tvs },
  selected,
  onSelect,
  onMore,
}: {
  profile: LocalProfile;
  selected: boolean;
  onSelect: () => void;
  onMore: () => void;
}) {
  const teles = count(tvs.length, t('tele'), t('teles'));
  return (
    <View style={[styles.card, selected && styles.selected]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={`${name}, ${teles}`}
        accessibilityState={{ checked: selected }}
        onPress={onSelect}
        style={({ pressed }) => [styles.choose, pressed && { opacity: 0.65 }]}
      >
        <Avatar name={name} size={54} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text numberOfLines={1} style={styles.name}>
            {name}
          </Text>
          <Text style={styles.detail}>
            {selected ? `${t('Activo')} · ${teles}` : teles}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('Opciones de')} ${name}`}
        onPress={onMore}
        style={({ pressed }) => [
          styles.more,
          pressed && { backgroundColor: glow.fieldActive },
        ]}
      >
        <MoreIcon color={glow.label} />
      </Pressable>
    </View>
  );
}

function NamePanel({
  title,
  submit,
  initial = '',
  error,
  onSubmit,
}: {
  title: string;
  submit: string;
  initial?: string;
  error: string;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState(initial);
  const unchanged = !name.trim() || name.trim() === initial;
  return (
    <>
      <Text accessibilityRole="header" style={formStyles.title}>
        {title}
      </Text>
      <Field
        label={t('Nombre')}
        value={name}
        onChangeText={setName}
        maxLength={40}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={() => {
          if (!unchanged) onSubmit(name);
        }}
      />
      {error && <Notice message={error} />}
      <GlowButton
        label={submit}
        disabled={unchanged}
        onPress={() => {
          onSubmit(name);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  detail: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: glow.border,
    backgroundColor: glow.field,
  },
  selected: { borderColor: colors.accent, backgroundImage: glow.card },
  choose: {
    flex: 1,
    minHeight: 86,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingLeft: 16,
    paddingVertical: 14,
  },
  name: { color: colors.text, fontSize: 19, fontWeight: '700' },
  more: {
    width: 48,
    height: 48,
    marginHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  action: { marginTop: 'auto', paddingTop: 12, paddingBottom: 8 },
});
