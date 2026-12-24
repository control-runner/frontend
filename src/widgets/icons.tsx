import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';

type Direction = 'up' | 'down' | 'left' | 'right';
const TURN: Record<Direction, string> = {
  up: '45deg',
  right: '135deg',
  down: '225deg',
  left: '315deg',
};

export function Chevron({
  to,
  color,
  size = 14,
}: {
  to: Direction;
  color: string;
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderColor: color,
        borderLeftWidth: 3,
        borderTopWidth: 3,
        borderTopLeftRadius: 3,
        transform: [{ rotate: TURN[to] }],
      }}
    />
  );
}

/** Barra redondeada: base de casi todos los trazos. */
function Bar({
  color,
  width,
  height,
  style,
}: {
  color: string;
  width: number;
  height: number;
  style?: ViewStyle;
}) {
  return (
    <View
      style={[
        { width, height, borderRadius: 1.5, backgroundColor: color },
        style,
      ]}
    />
  );
}

function Triangle({ color, back }: { color: string; back?: boolean }) {
  return (
    <View
      style={[
        styles.triangle,
        back
          ? { borderRightWidth: 12, borderRightColor: color }
          : { borderLeftWidth: 12, borderLeftColor: color },
      ]}
    />
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <View style={styles.row}>{children}</View>
);
const Box = ({ children }: { children: ReactNode }) => (
  <View style={styles.box}>{children}</View>
);

const plus = (color: string) => (
  <Box>
    <Bar color={color} width={20} height={3} style={styles.layer} />
    <Bar color={color} width={3} height={20} style={styles.layer} />
  </Box>
);
const minus = (color: string) => (
  <Box>
    <Bar color={color} width={20} height={3} />
  </Box>
);

/** Íconos hechos con vistas: evitan añadir una librería por 17 trazos. */
export const commandIcons: Record<
  Exclude<RemoteCommand, 'ok'>,
  (color: string) => ReactNode
> = {
  up: (color) => <Chevron to="up" color={color} size={16} />,
  down: (color) => <Chevron to="down" color={color} size={16} />,
  left: (color) => <Chevron to="left" color={color} size={16} />,
  right: (color) => <Chevron to="right" color={color} size={16} />,
  volumeUp: plus,
  volumeDown: minus,
  channelUp: (color) => <Chevron to="up" color={color} />,
  channelDown: (color) => <Chevron to="down" color={color} />,
  back: (color) => (
    <Box>
      <View style={[styles.layer, { left: 4 }]}>
        <Chevron to="left" color={color} size={12} />
      </View>
      <Bar
        color={color}
        width={18}
        height={3}
        style={{ ...styles.layer, left: 3 }}
      />
    </Box>
  ),
  home: (color) => (
    <Box>
      <View style={[styles.layer, { top: 5 }]}>
        <Chevron to="up" color={color} size={15} />
      </View>
      <View style={[styles.house, { borderColor: color }]} />
    </Box>
  ),
  options: (color) => (
    <Box>
      {['0deg', '60deg', '120deg'].map((rotate) => (
        <Bar
          key={rotate}
          color={color}
          width={3}
          height={20}
          style={{ ...styles.layer, transform: [{ rotate }] }}
        />
      ))}
    </Box>
  ),
  power: (color) => (
    <Box>
      <View style={[styles.ring, { borderColor: color }]} />
      <Bar
        color={color}
        width={3}
        height={11}
        style={{ ...styles.layer, top: 0 }}
      />
    </Box>
  ),
  mute: (color) => (
    <Box>
      <Bar
        color={color}
        width={6}
        height={9}
        style={{ ...styles.layer, left: 3 }}
      />
      <View style={[styles.horn, { borderRightColor: color }]} />
      <Bar
        color={color}
        width={7}
        height={28}
        style={{ ...styles.slash, ...styles.layer }}
      />
    </Box>
  ),
  rewind: (color) => (
    <Row>
      <Triangle color={color} back />
      <Triangle color={color} back />
    </Row>
  ),
  playPause: (color) => (
    <Row>
      <Triangle color={color} />
      <Bar color={color} width={3} height={15} style={{ marginLeft: 4 }} />
      <Bar color={color} width={3} height={15} style={{ marginLeft: 3 }} />
    </Row>
  ),
  fastForward: (color) => (
    <Row>
      <Triangle color={color} />
      <Triangle color={color} />
    </Row>
  ),
};

export function TvIcon({ color, size = 28 }: { color: string; size?: number }) {
  return (
    <View style={{ alignItems: 'center', gap: size * 0.1 }}>
      <View
        style={{
          width: size,
          height: size * 0.64,
          borderWidth: 2.5,
          borderRadius: size * 0.16,
          borderColor: color,
        }}
      />
      <Bar color={color} width={size * 0.5} height={2.5} />
    </View>
  );
}

export function UserIcon({ color }: { color: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      <View style={[styles.head, { borderColor: color }]} />
      <View style={[styles.shoulders, { borderColor: color }]} />
    </View>
  );
}

export function MoreIcon({ color }: { color: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[0, 1, 2].map((dot) => (
        <Bar
          key={dot}
          color={color}
          width={5}
          height={5}
          style={styles.round}
        />
      ))}
    </View>
  );
}

/** Muestra el modo al que se cambia: panel táctil o cruceta. */
export function PadModeIcon({
  mode,
  color,
}: {
  mode: 'cross' | 'touch';
  color: string;
}) {
  if (mode === 'touch')
    return (
      <View style={[styles.touch, { borderColor: color }]}>
        <Bar color={color} width={6} height={6} style={styles.round} />
      </View>
    );
  return (
    <View style={styles.cross}>
      <Bar color={color} width={20} height={7} style={styles.layer} />
      <Bar color={color} width={7} height={20} style={styles.layer} />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { width: 12, height: 12, borderRadius: 6, borderWidth: 2.5 },
  shoulders: {
    width: 24,
    height: 11,
    borderWidth: 2.5,
    borderBottomWidth: 0,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  round: { borderRadius: 3 },
  touch: {
    width: 22,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderRadius: 6,
  },
  cross: {
    width: 22,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { height: 26, flexDirection: 'row', alignItems: 'center' },
  layer: { position: 'absolute' },
  triangle: {
    width: 0,
    height: 0,
    borderTopWidth: 8,
    borderBottomWidth: 8,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  house: {
    position: 'absolute',
    bottom: 2,
    width: 16,
    height: 11,
    borderWidth: 3,
    borderTopWidth: 0,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  ring: {
    width: 22,
    height: 22,
    marginTop: 3,
    borderRadius: 11,
    borderWidth: 3,
    borderTopColor: 'transparent',
  },
  slash: {
    borderWidth: 2,
    borderRadius: 4,
    borderColor: '#1A1330',
    transform: [{ rotate: '-45deg' }],
  },
  horn: {
    position: 'absolute',
    left: 6,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderRightWidth: 10,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
});
