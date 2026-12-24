import { t } from '@/shared/i18n';
import { useSyncExternalStore } from 'react';
import { profiles, useProfiles } from '@/entities/profile/profiles';
import { authClient, baseURL } from './client';
import { profileApi } from './profileApi';

export const accountsEnabled = !!authClient;

const listeners = new Set<() => void>();
let account = { email: null as string | null, busy: false, deleting: false };

function update(changes: Partial<typeof account>) {
  account = { ...account, ...changes };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAccount() {
  const { expired } = useProfiles();
  const current = useSyncExternalStore(subscribe, () => account);
  return expired ? { ...current, email: null } : current;
}

class AccountError extends Error {}

function check(error: { code?: string; status: number } | null) {
  if (!error) return;
  if (error.status === 429)
    throw new AccountError(
      t('Demasiados intentos. Espera un momento y vuelve a intentarlo.'),
    );
  switch (error.code) {
    case 'INVALID_PASSWORD':
      throw new AccountError(t('La contraseña es incorrecta.'));
    case 'INVALID_EMAIL_OR_PASSWORD':
    case 'USER_NOT_FOUND':
      throw new AccountError(t('El correo o la contraseña son incorrectos.'));
    case 'INVALID_EMAIL':
      throw new AccountError(t('Escribe un correo válido.'));
    case 'PASSWORD_TOO_SHORT':
      throw new AccountError(t('Usa al menos 8 caracteres en la contraseña.'));
    case 'PASSWORD_TOO_LONG':
      throw new AccountError(t('La contraseña es demasiado larga.'));
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      throw new AccountError(t('Ya hay una cuenta con ese correo.'));
    case 'INVALID_OTP':
      throw new AccountError(t('El código no es correcto.'));
    case 'OTP_EXPIRED':
    case 'TOO_MANY_ATTEMPTS':
      throw new AccountError(t('El código ya no sirve. Pide otro.'));
    case 'SESSION_EXPIRED':
      throw new AccountError(t('Vuelve a iniciar sesión.'));
  }
  throw new AccountError(
    t('No se pudo completar la solicitud. Inténtalo de nuevo.'),
  );
}

type Client = NonNullable<typeof authClient>;

async function run<T>(action: (client: Client) => Promise<T>) {
  if (!authClient || account.busy)
    throw new AccountError(t('Inténtalo de nuevo en un momento.'));
  update({ busy: true });
  try {
    return await action(authClient);
  } catch (cause) {
    if (cause instanceof AccountError) throw cause;
    throw new AccountError(
      t(
        'No se pudo completar la operación. Comprueba tu conexión e inténtalo de nuevo.',
      ),
    );
  } finally {
    update({ busy: false, deleting: false });
  }
}

async function connect(client: Client, expected: string) {
  const { data, error } = await client.getSession();
  if (error?.status === 401 || (!error && data?.user.id !== expected)) {
    profiles.expire();
    throw new AccountError(t('Vuelve a iniciar sesión.'));
  }
  check(error);
  const cookie = await client.getCookie();
  if (!data?.user.id || data.user.id !== expected || !cookie || !baseURL) {
    throw new AccountError(t('Vuelve a iniciar sesión.'));
  }
  void profiles.login(expected, profileApi(baseURL, cookie));
  update({ email: data.user.email });
}

export function resumeAccount() {
  if (!authClient || account.busy) return;
  const { owner, expired } = profiles.getSnapshot();
  if (!owner || expired) return;
  if (account.email) return profiles.sync();
  return run((client) => connect(client, owner)).catch(() => undefined);
}

export function retryOnEdit() {
  if (!account.email) void resumeAccount();
}

async function otp(client: Client, path: string, body: object) {
  const { error } = await client.$fetch<unknown>('/email-otp/' + path, {
    method: 'POST',
    body,
  });
  check(error);
}

const sendCode = (client: Client, email: string) =>
  otp(client, 'send-verification-otp', { email, type: 'email-verification' });

/** Devuelve `false` si antes hay que confirmar el correo con un código. */
async function enter(client: Client, email: string, password: string) {
  const { data, error } = await client.signIn.email({ email, password });
  if (error?.code === 'EMAIL_NOT_VERIFIED') {
    await sendCode(client, email);
    return false;
  }
  check(error);
  if (!data?.user.id) throw new AccountError(t('Vuelve a iniciar sesión.'));
  await connect(client, data.user.id);
  return true;
}

/** El código ya se gastó: si falla la entrada, reintentar con él no sirve. */
const enterAfterCode = (client: Client, email: string, password: string) =>
  enter(client, email, password).catch(() => {
    throw new AccountError(
      t(
        'Código aceptado, pero no se pudo entrar. Vuelve e inicia sesión con tu contraseña.',
      ),
    );
  });

export const signIn = (email: string, password: string) =>
  run((client) => enter(client, email, password));

/** Crea la cuenta; el servidor envía el código para confirmar el correo. */
export const signUp = (email: string, password: string) =>
  run(async (client) => {
    const { error } = await client.signUp.email({
      email,
      password,
      name: email.split('@')[0],
    });
    check(error);
  });

export const resendCode = (email: string) =>
  run((client) => sendCode(client, email));

export const confirmEmail = (email: string, password: string, code: string) =>
  run(async (client) => {
    await otp(client, 'verify-email', { email, otp: code });
    await enterAfterCode(client, email, password);
  });

export const requestReset = (email: string) =>
  run((client) => otp(client, 'request-password-reset', { email }));

export const resetPassword = (email: string, password: string, code: string) =>
  run(async (client) => {
    await otp(client, 'reset-password', { email, otp: code, password });
    await enterAfterCode(client, email, password);
  });

export function signOut() {
  return run(async (client) => {
    profiles.logout();
    update({ email: null });
    await client.signOut().catch(() => undefined);
  });
}

/** Cierra las demás sesiones y renueva la de este teléfono. */
export const changePassword = (currentPassword: string, newPassword: string) =>
  run(async (client) => {
    const { owner } = profiles.getSnapshot();
    if (!owner) throw new AccountError(t('Vuelve a iniciar sesión.'));
    const { error } = await client.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });
    check(error);
    await connect(client, owner);
  });

export function deleteAccount(password: string) {
  return run(async (client) => {
    const { owner, expired } = profiles.getSnapshot();
    if (!password || !account.email || !owner || expired)
      throw new AccountError(t('Comprueba tu sesión y tu contraseña.'));
    update({ deleting: true });
    const api = await profiles.pauseForDeletion();
    if (!api) throw new AccountError(t('Vuelve a iniciar sesión.'));
    try {
      const { data, error } = await client.deleteUser({ password });
      if (error?.status === 401) profiles.expire();
      check(error);
      if (!data?.success)
        throw new AccountError(t('No se pudo eliminar la cuenta.'));
    } catch (error) {
      if (!profiles.getSnapshot().expired) void profiles.login(owner, api);
      throw error;
    }
    update({ email: null });
    profiles.logout();
    await client.signOut().catch(() => undefined);
  });
}
