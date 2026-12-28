import { expect, it, mock } from 'bun:test';
import { createProfileStore } from '@/entities/profile/store';
import { profileApi } from '@/features/account/profileApi';

const profiles = createProfileStore(
  {
    getItem: () => null,
    setItem: () => {},
    deleteItemAsync: async () => {},
  },
  () => crypto.randomUUID(),
);
const user = { id: 'a', email: 'a@example.test' };
type Reply<T> = {
  data: T | null;
  error: { status: number; code: string; message?: string } | null;
};
const success: Reply<{ user: typeof user }> = { data: { user }, error: null };
const client = {
  signIn: { email: mock(async () => success) },
  signUp: { email: mock(async () => ({ data: { token: null }, error: null })) },
  $fetch: mock(async (_path: string, _init: { body: object }) => ({
    data: { success: true },
    error: null as { status: number; code: string } | null,
  })),
  getSession: mock(async () => success),
  getCookie: async () => 'test-session',
  signOut: mock(async () => {}),
  changePassword: mock(async (_body: object) => ({
    data: {},
    error: null as { status: number; code: string } | null,
  })),
  deleteUser: mock(async (): Promise<Reply<{ success: boolean }>> => ({
    data: { success: true },
    error: null,
  })),
};
const baseURL = 'https://example.test';
void mock.module('@/entities/profile/profiles', () => ({
  profiles,
  useProfiles: profiles.getSnapshot,
}));
void mock.module('@/features/account/client', () => ({
  authClient: client,
  baseURL,
}));
const {
  changePassword,
  confirmEmail,
  deleteAccount,
  requestReset,
  resendCode,
  resetPassword,
  resumeAccount,
  retryOnEdit,
  signIn,
  signOut,
  signUp,
} = await import('@/features/account/account');

it('no asocia perfiles a una sesión distinta y traduce errores sin mostrar el mensaje del servidor', async () => {
  client.signIn.email.mockResolvedValueOnce({
    data: null,
    error: {
      status: 401,
      code: 'INVALID_EMAIL_OR_PASSWORD',
      message: 'private',
    },
  });
  await expect(signIn(user.email, 'password')).rejects.toThrow(
    'El correo o la contraseña son incorrectos.',
  );
  client.getSession.mockResolvedValueOnce({
    data: { user: { ...user, id: 'b' } },
    error: null,
  });
  await expect(signIn(user.email, 'password')).rejects.toThrow(
    'iniciar sesión',
  );
  expect(profiles.getSnapshot().owner).toBeNull();
});

it('evita el doble envío y conserva los perfiles al rechazar la contraseña de borrado', async () => {
  const original = globalThis.fetch;
  const fetchMock = mock(async () => new Response(null, { status: 503 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  try {
    client.signIn.email.mockClear();
    const login = signIn(user.email, 'password');
    await expect(signIn(user.email, 'password')).rejects.toThrow();
    expect(await login).toBe(true);
    expect(client.signIn.email).toHaveBeenCalledTimes(1);
    const id = profiles.getSnapshot().active.id;
    client.deleteUser.mockResolvedValueOnce({
      data: null,
      error: { status: 400, code: 'INVALID_PASSWORD' },
    });
    await expect(deleteAccount('incorrecta')).rejects.toThrow(
      'contraseña es incorrecta',
    );
    expect(profiles.getSnapshot()).toMatchObject({
      owner: 'a',
      active: { id },
    });
    await deleteAccount('password');
    expect(profiles.getSnapshot()).toMatchObject({
      owner: null,
      active: { name: 'Casa', tvs: [] },
    });
    expect(profiles.getSnapshot().active.id).not.toBe(id);
    await signIn(user.email, 'password');
    client.signOut.mockRejectedValueOnce(new Error());
    await signOut();
    expect(profiles.getSnapshot().owner).toBeNull();
    await profiles.sync();
  } finally {
    globalThis.fetch = original;
  }
});

it('confirma el correo con un código antes de entrar', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = mock(
    async () => new Response(null, { status: 503 }),
  ) as unknown as typeof fetch;
  const email = user.email;
  const notVerified = {
    data: null,
    error: { status: 403, code: 'EMAIL_NOT_VERIFIED' },
  };
  try {
    client.$fetch.mockClear();
    client.signIn.email.mockClear();
    await signUp(email, 'password');
    expect(client.signIn.email).not.toHaveBeenCalled();
    expect(profiles.getSnapshot().owner).toBeNull();

    client.signIn.email.mockResolvedValueOnce(notVerified as never);
    expect(await signIn(email, 'password')).toBe(false);
    await resendCode(email);

    client.$fetch.mockResolvedValueOnce({
      data: null as never,
      error: { status: 400, code: 'INVALID_OTP' },
    });
    await expect(confirmEmail(email, 'password', '000000')).rejects.toThrow(
      'El código no es correcto.',
    );
    expect(profiles.getSnapshot().owner).toBeNull();

    await confirmEmail(email, 'password', '123456');
    expect(profiles.getSnapshot().owner).toBe('a');
    const resend = { email, type: 'email-verification' };
    expect(
      client.$fetch.mock.calls.map(([path, { body }]) => [path, body]),
    ).toEqual([
      ['/email-otp/send-verification-otp', resend],
      ['/email-otp/send-verification-otp', resend],
      ['/email-otp/verify-email', { email, otp: '000000' }],
      ['/email-otp/verify-email', { email, otp: '123456' }],
    ]);
    await signOut();
  } finally {
    globalThis.fetch = original;
  }
});

it('cambia la contraseña, cierra las otras sesiones y renueva la propia', async () => {
  const original = globalThis.fetch;
  const fetchMock = mock(async () => new Response(null, { status: 503 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  try {
    await expect(changePassword('password', 'nueva-123')).rejects.toThrow(
      'iniciar sesión',
    );
    expect(client.changePassword).not.toHaveBeenCalled();

    await signIn(user.email, 'password');
    client.changePassword.mockResolvedValueOnce({
      data: null as never,
      error: { status: 400, code: 'INVALID_PASSWORD' },
    });
    await expect(changePassword('otra', 'nueva-123')).rejects.toThrow(
      'La contraseña es incorrecta.',
    );
    client.getSession.mockClear();
    await changePassword('password', 'nueva-123');
    expect(client.changePassword).toHaveBeenLastCalledWith({
      currentPassword: 'password',
      newPassword: 'nueva-123',
      revokeOtherSessions: true,
    });
    expect(client.getSession).toHaveBeenCalledTimes(1);
    expect(profiles.getSnapshot()).toMatchObject({
      owner: 'a',
      expired: false,
    });
    await signOut();
  } finally {
    globalThis.fetch = original;
  }
});

it('cambia la contraseña con un código y avisa si después no puede entrar', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = mock(
    async () => new Response(null, { status: 503 }),
  ) as unknown as typeof fetch;
  const email = user.email;
  try {
    client.$fetch.mockClear();
    await requestReset(email);
    client.signIn.email.mockRejectedValueOnce(new Error());
    await expect(resetPassword(email, 'nueva-123', '123456')).rejects.toThrow(
      'Código aceptado',
    );
    expect(profiles.getSnapshot().owner).toBeNull();
    await resetPassword(email, 'nueva-123', '123456');
    expect(profiles.getSnapshot().owner).toBe('a');
    expect(client.$fetch.mock.calls[1]?.[1].body).toEqual({
      email,
      otp: '123456',
      password: 'nueva-123',
    });
    await signOut();
  } finally {
    globalThis.fetch = original;
  }
});

it('reintenta restaurar la sesión al editar tras arrancar sin red', async () => {
  const original = globalThis.fetch;
  const sent = Promise.withResolvers<void>();
  globalThis.fetch = mock(async () => {
    sent.resolve();
    return new Response(null, { status: 503 });
  }) as unknown as typeof fetch;
  try {
    await profiles.login(user.id, {
      ...profileApi(baseURL, 'test-session'),
      list: async () => ({ status: 503 }),
    });
    await profiles.pauseForDeletion();
    client.getSession.mockRejectedValueOnce(new Error());
    await resumeAccount();
    const unsubscribe = profiles.subscribe(retryOnEdit);
    profiles.rename(profiles.getSnapshot().active.id, 'Oficina');
    unsubscribe();
    await sent.promise;
    await profiles.sync();
    expect(profiles.getSnapshot().active.name).toBe('Oficina');
    await signOut();
  } finally {
    globalThis.fetch = original;
  }
});

it('envía solo los campos de perfil y la cookie de su sesión con credentials omit', async () => {
  const original = globalThis.fetch;
  const fetchMock = mock(async (url: string, init: RequestInit) => {
    if (init.method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json(
      init.method === 'PUT' ? { version: 1 } : { profiles: [] },
    );
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  try {
    const api = profileApi(baseURL, 'test-session');
    const tv = {
      id: '1',
      brandId: 'roku',
      host: '10.0.0.1',
      name: 'Sala',
      isDefault: true,
    } as const;
    const profile = {
      id: crypto.randomUUID(),
      name: 'Casa',
      version: 0,
      tvs: [{ ...tv, token: 'private' }],
      dirty: true,
    };
    expect(await api.put(profile)).toEqual({ status: 200, version: 1 });
    expect(await api.list()).toEqual({ status: 200, profiles: [] });
    expect(await api.remove(profile.id)).toEqual({ status: 204 });
    const url = baseURL + '/api/profiles';
    expect(fetchMock.mock.calls.map(([address]) => address)).toEqual([
      url + '/' + profile.id,
      url,
      url + '/' + profile.id,
    ]);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init).toMatchObject({
        credentials: 'omit',
        headers: { Cookie: 'test-session' },
      });
    }
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      name: 'Casa',
      version: 0,
      tvs: [tv],
    });
  } finally {
    globalThis.fetch = original;
  }
});
