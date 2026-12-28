import { t } from '@/shared/i18n';
import { StyleSheet, Text, View } from 'react-native';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';
import { glow } from '@/shared/theme';
import { CommandButton, type CommandProps } from './CommandButton';

export function VolumeChannelBar({
  channels,
  ...props
}: CommandProps & { channels: boolean }) {
  return (
    <View style={styles.bar}>
      <Rocker label={t('VOL')} up="volumeUp" down="volumeDown" {...props} />
      <View style={styles.middle}>
        <CommandButton
          command="mute"
          caption={t('Silencio')}
          {...props}
          style={styles.half}
        />
        <View style={[styles.group, styles.half, styles.media]}>
          <CommandButton bare command="rewind" {...props} />
          <CommandButton bare command="playPause" {...props} />
          <CommandButton bare command="fastForward" {...props} />
        </View>
      </View>
      {channels && (
        <Rocker
          label={t('CANAL')}
          up="channelUp"
          down="channelDown"
          {...props}
        />
      )}
    </View>
  );
}

function Rocker({
  label,
  up,
  down,
  ...props
}: CommandProps & { label: string; up: RemoteCommand; down: RemoteCommand }) {
  return (
    <View style={[styles.group, styles.rocker]}>
      <CommandButton bare command={up} {...props} />
      <Text style={styles.label}>{label}</Text>
      <CommandButton bare command={down} {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', height: 156, gap: 12 },
  group: {
    borderWidth: 1,
    borderColor: glow.border,
    backgroundImage: glow.key,
  },
  rocker: { width: 74, borderRadius: 37, alignItems: 'stretch' },
  middle: { flex: 1, gap: 12 },
  half: { flex: 0, height: 72 },
  media: { flexDirection: 'row', borderRadius: 24 },
  label: {
    color: glow.label,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
  },
});
