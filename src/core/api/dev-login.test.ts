import { getDevCredential, isDevLoginAvailable } from './dev-login';

const ISSUER = 'http://127.0.0.1:34020/e2e/token';
const globals = globalThis as unknown as { __DEV__: boolean };

const respond = (status: number, body: unknown) =>
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: status < 300, status, json: async () => body } as Response);

describe('login de teste', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_DEV_LOGIN_URL = ISSUER;
  });

  afterEach(() => {
    globals.__DEV__ = true;
    delete process.env.EXPO_PUBLIC_DEV_LOGIN_URL;
    jest.restoreAllMocks();
  });

  it('pede ao emissor local o token do aluno de teste', async () => {
    const fetchSpy = respond(200, { idToken: 'token-de-teste' });

    await expect(getDevCredential()).resolves.toEqual({ idToken: 'token-de-teste' });
    expect(fetchSpy).toHaveBeenCalledWith(`${ISSUER}?provider=google&sub=aluno-teste`);
  });

  it.each([
    ['recusa do emissor', 404, {}],
    ['resposta sem token', 200, {}],
  ])('com %s, falha', async (_case, status, body) => {
    respond(status, body);

    await expect(getDevCredential()).rejects.toThrow();
  });

  it.each([
    ['sem o endereço do emissor', undefined, true],
    ['com um emissor fora da máquina', 'https://emissor.example.com/token', true],
    ['fora do desenvolvimento', ISSUER, false],
  ])('%s, não existe', async (_case, url, dev) => {
    if (url === undefined) delete process.env.EXPO_PUBLIC_DEV_LOGIN_URL;
    else process.env.EXPO_PUBLIC_DEV_LOGIN_URL = url;
    globals.__DEV__ = dev;
    const fetchSpy = respond(200, { idToken: 'x' });

    expect(isDevLoginAvailable()).toBe(false);
    await expect(getDevCredential()).rejects.toThrow('DEV_LOGIN_UNAVAILABLE');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
