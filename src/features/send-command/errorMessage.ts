import { ProfileValidationError } from '@/entities/profile/store';
import {
  TVRemoteError,
  type TVRemoteErrorCode,
} from '@/entities/tv/domain/ports/TVRemotePort';
import { t, type Phrase } from '@/shared/i18n';

const messages: Record<TVRemoteErrorCode, Phrase> = {
  unreachable:
    'La TV no responde. Comprueba que esté encendida, que use la misma red Wi-Fi y que la IP sea correcta.',
  blocked:
    'La Roku no permite el control. Ve a Configuración → Sistema → Configuración avanzada del sistema → Control por apps móviles → Habilitado. A veces está dentro de Acceso a la red.',
  unexpected:
    'La respuesta no es la esperada. Comprueba que la IP sea de una Roku.',
};

export function errorMessage(error: unknown): string {
  if (error instanceof TVRemoteError) return t(messages[error.code]);
  if (error instanceof ProfileValidationError) return error.message;
  if (error instanceof RangeError) {
    return t('Escribe una IP de tu red local, por ejemplo 192.168.1.20.');
  }
  return t('No se pudo acceder a las teles guardadas. Inténtalo de nuevo.');
}
