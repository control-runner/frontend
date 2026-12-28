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
    'La respuesta no es la esperada. Comprueba que la IP sea de una tele compatible.',
  denied:
    'La tele no dio permiso. Inténtalo otra vez y acepta el aviso o escribe el código que sale en su pantalla.',
  untrusted:
    'La tele cambió su certificado de seguridad. Si la actualizaste o restableciste, elimínala y agrégala otra vez.',
  unsupported: 'Esta marca necesita la app instalada. En Expo Go no funciona.',
  protected:
    'Este modelo solo se deja controlar por la app de su fabricante. No podemos conectarlo.',
};

export function errorMessage(error: unknown): string {
  if (error instanceof TVRemoteError) return t(messages[error.code]);
  if (error instanceof ProfileValidationError) return error.message;
  if (error instanceof RangeError) {
    return t('Escribe una IP de tu red local, por ejemplo 192.168.1.20.');
  }
  return t('No se pudo acceder a las teles guardadas. Inténtalo de nuevo.');
}
