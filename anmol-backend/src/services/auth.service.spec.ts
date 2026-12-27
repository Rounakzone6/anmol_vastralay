import { randomUUID } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { redis } from '@backend/config/redis.config';
import { AuthService } from './auth.service';

jest.mock('@backend/config/redis.config', () => {
  if (!process.env.TEST_REDIS_URL) return { redis: {} };
  const { Redis } = jest.requireActual<typeof import('ioredis')>('ioredis');
  return {
    redis: new Redis(process.env.TEST_REDIS_URL, { maxRetriesPerRequest: 1 }),
  };
});

function setup() {
  const user = {
    findFirst: jest.fn().mockResolvedValue(null),
    findUnique: jest.fn().mockResolvedValue(null),
    create: jest
      .fn()
      .mockImplementation(({ data }) =>
        Promise.resolve({ ...data, id: 'new' }),
      ),
    update: jest
      .fn()
      .mockImplementation(({ data }) =>
        Promise.resolve({ ...data, id: 'linked', role: 'CUSTOMER' }),
      ),
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('session') };
  const welcome = { sendWelcomeEmail: jest.fn().mockResolvedValue(true) };
  const otp = { sendEmailOtp: jest.fn().mockResolvedValue(true) };
  const service = new AuthService(
    { user, $primary: () => ({ user }) } as never,
    jwt as never,
    welcome as never,
    otp as never,
  );
  return { user, service, jwt, otp, welcome };
}

const googleId = process.env.GOOGLE_CLIENT_ID;
afterEach(() => {
  jest.restoreAllMocks();
  if (googleId === undefined) delete process.env.GOOGLE_CLIENT_ID;
  else process.env.GOOGLE_CLIENT_ID = googleId;
});
afterAll(() => {
  if (process.env.TEST_REDIS_URL) redis.disconnect();
});

function google(payload: Record<string, unknown>) {
  process.env.GOOGLE_CLIENT_ID = 'test-client';
  return jest
    .spyOn(OAuth2Client.prototype, 'verifyIdToken')
    .mockImplementation(
      jest.fn().mockResolvedValue({ getPayload: () => payload }),
    );
}

it('links verified Gmail only to an unlinked record with the same email', async () => {
  const email = 'example@gmail.com';
  const verify = google({ sub: 'google', email, email_verified: true });
  const { service, user } = setup();
  user.findUnique
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ id: 'linked', googleId: null, email });
  await expect(service.googleAuth('test')).resolves.toMatchObject({
    token: 'session',
    user: { id: 'linked' },
  });
  expect(verify).toHaveBeenCalledWith({
    idToken: 'test',
    audience: 'test-client',
  });
  expect(user.update).toHaveBeenCalledWith({
    where: { id: 'linked', AND: { googleId: null } },
    data: { googleId: 'google', emailVerified: true },
  });
});

it.each([
  { email: 'user@gmail.com', email_verified: false, linked: null },
  { email: 'user@gmail.com', email_verified: true, linked: 'different' },
  { email: 'user@example.com', email_verified: true, linked: null },
])(
  'does not auto-link a conflicting or unverified identity %j',
  async ({ email, email_verified, linked }) => {
    google({ sub: 'google', email, email_verified });
    const { service, user, jwt } = setup();
    user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'existing', googleId: linked, email });
    await expect(service.googleAuth('test')).rejects.toThrow();
    expect(user.update).not.toHaveBeenCalled();
    expect(user.create).not.toHaveBeenCalled();
    expect(jwt.signAsync).not.toHaveBeenCalled();
  },
);

(process.env.TEST_REDIS_URL ? it : it.skip)(
  'retries failed delivery, consumes registration once, and creates no abandoned account',
  async () => {
    const { service, user, otp, welcome } = setup();
    const email = randomUUID() + '@example.test';
    const input = { email, name: 'Test', password: 'sample-password' };
    otp.sendEmailOtp.mockResolvedValueOnce(false);
    await expect(service.register(input)).rejects.toThrow('Failed to send');
    await service.register(input);
    await expect(service.register(input)).rejects.toThrow('60 seconds');
    expect(user.create).not.toHaveBeenCalled();
    expect(welcome.sendWelcomeEmail).not.toHaveBeenCalled();
    const code = String(otp.sendEmailOtp.mock.calls[1][1]);
    await expect(service.verifyOtp(email, code, 'LOGIN')).rejects.toThrow(
      'Invalid',
    );
    const verify = () => service.verifyOtp(email, code, 'REGISTER');
    const results = await Promise.allSettled([verify(), verify()]);
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(user.create).toHaveBeenCalledTimes(1);
    expect(user.create.mock.calls[0][0].data.password).not.toEqual(
      input.password,
    );
    expect(welcome.sendWelcomeEmail).toHaveBeenCalledTimes(1);
  },
);
