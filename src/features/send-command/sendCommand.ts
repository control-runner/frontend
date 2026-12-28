import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import type { TVRemotePort } from '@/entities/tv/domain/ports/TVRemotePort';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';

export function sendCommand(
  remote: TVRemotePort,
  command: RemoteCommand,
  previous: Promise<void>,
): Promise<void> {
  void Promise.resolve()
    .then(() => impactAsync(ImpactFeedbackStyle.Light))
    .catch(() => undefined);
  return previous.then(() => remote.sendKey(command));
}
