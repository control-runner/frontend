import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import type { TVRemotePort } from '@/entities/tv/domain/ports/TVRemotePort';
import type { RemoteCommand } from '@/entities/tv/domain/remoteCommand';

export function sendCommand(remote: TVRemotePort, command: RemoteCommand) {
  void Promise.resolve()
    .then(() => impactAsync(ImpactFeedbackStyle.Light))
    .catch(() => undefined);
  return remote.sendKey(command);
}
