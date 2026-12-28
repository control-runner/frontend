import {
  TVRemoteError,
  type TVRemotePort,
  type TVStatus,
} from '../domain/ports/TVRemotePort';
import type { RemoteCommand } from '../domain/remoteCommand';
import type { TVIdentity } from '../domain/tv';
import { askTv } from './askTv';
import { readTag } from './xml';

const SERVICE = 'urn:panasonic-com:service:p00NetworkControl:1';
const KEYS: Record<Exclude<RemoteCommand, 'playPause'>, string> = {
  up: 'UP',
  down: 'DOWN',
  left: 'LEFT',
  right: 'RIGHT',
  ok: 'ENTER',
  back: 'RETURN',
  home: 'HOME',
  options: 'SUBMENU',
  volumeUp: 'VOLUP',
  volumeDown: 'VOLDOWN',
  mute: 'MUTE',
  channelUp: 'CH_UP',
  channelDown: 'CH_DOWN',
  rewind: 'REW',
  fastForward: 'FF',
  power: 'POWER',
};

export class PanasonicAdapter implements TVRemotePort {
  private playing = true;

  constructor(
    private readonly host: string,
    private readonly timeoutMs = 3000,
  ) {}

  async connect(): Promise<TVIdentity> {
    const { body } = await this.ask('/nrc/ddd.xml');
    const id = readTag(body, 'UDN')?.replace(/^uuid:/, '');
    if (!id || !/panasonic/i.test(readTag(body, 'manufacturer') ?? ''))
      throw new TVRemoteError('unexpected');
    const service = await this.ask('/nrc/sdd_0.xml');
    if (service.body.includes('X_GetEncryptSessionId'))
      throw new TVRemoteError('protected');
    return {
      id: id.slice(0, 64),
      name: readTag(body, 'friendlyName')?.slice(0, 100) ?? 'Panasonic',
    };
  }

  async disconnect(): Promise<void> {}

  async sendKey(command: RemoteCommand): Promise<void> {
    let key: string;
    if (command === 'playPause') {
      this.playing = !this.playing;
      key = this.playing ? 'PLAY' : 'PAUSE';
    } else key = KEYS[command];
    await this.ask('/nrc/control_0', {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        SOAPAction: `"${SERVICE}#X_SendKey"`,
      },
      body:
        '<?xml version="1.0" encoding="utf-8"?>' +
        '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
        `<s:Body><m:X_SendKey xmlns:m="${SERVICE}"><X_KeyEvent>NRC_${key}-ONOFF</X_KeyEvent></m:X_SendKey></s:Body>` +
        '</s:Envelope>',
    });
  }

  async getStatus(): Promise<TVStatus> {
    try {
      await this.connect();
      return 'on';
    } catch {
      return 'unreachable';
    }
  }

  private async ask(path: string, init?: RequestInit) {
    const reply = await askTv(
      `http://${this.host}:55000${path}`,
      this.timeoutMs,
      init,
    );
    if (reply.status !== 200) throw new TVRemoteError('unexpected');
    return reply;
  }
}
