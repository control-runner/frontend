import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { glow } from '@/shared/theme';
import { CommandButton, type CommandProps } from './CommandButton';
import { padSize } from './remoteLayout';

export function DPadController(props: CommandProps) {
  const { width, height } = useWindowDimensions();
  const size = padSize(width, height);
  const center = size * 0.38;

  return (
    <View
      style={[styles.pad, { width: size, height: size, borderRadius: size }]}
    >
      <CommandButton bare command="up" {...props} />
      <View style={{ flexDirection: 'row', height: center }}>
        <CommandButton bare command="left" {...props} />
        <View
          style={[
            styles.well,
            { width: center, height: center, borderRadius: center },
          ]}
        >
          <CommandButton
            bare
            command="ok"
            {...props}
            style={{ ...styles.ok, borderRadius: center }}
          />
        </View>
        <CommandButton bare command="right" {...props} />
      </View>
      <CommandButton bare command="down" {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  pad: {
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: glow.border,
    backgroundImage: glow.pad,
    boxShadow: glow.halo,
  },
  well: { padding: 7, backgroundColor: '#07040F' },
  ok: { backgroundImage: glow.button, boxShadow: glow.shadow },
});
