import { isLocalDevUrl, isSecureUrl } from './secure-url';

const globals = globalThis as unknown as { __DEV__: boolean };

describe('endereços aceitos', () => {
  afterEach(() => {
    globals.__DEV__ = true;
  });

  it('em desenvolvimento, aceita HTTP só para a própria máquina', () => {
    expect(isSecureUrl('http://127.0.0.1:38080')).toBe(true);
    expect(isSecureUrl('http://localhost:39000/fotos?x=1')).toBe(true);
    expect(isSecureUrl('http://10.0.2.2/e2e/token')).toBe(true);
  });

  it.each([
    'http://api.example.com',
    'http://127.0.0.1.example.com',
    'http://localhost:80@example.com',
    'http://192.168.0.10:38080',
    'ftp://localhost',
  ])('recusa %s', (url) => {
    expect(isSecureUrl(url)).toBe(false);
  });

  it('fora do desenvolvimento, só HTTPS', () => {
    globals.__DEV__ = false;

    expect(isSecureUrl('http://127.0.0.1:38080')).toBe(false);
    expect(isLocalDevUrl('http://localhost')).toBe(false);
    expect(isSecureUrl('https://api.example.com')).toBe(true);
  });
});
