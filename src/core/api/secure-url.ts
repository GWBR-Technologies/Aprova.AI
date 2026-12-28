// Endereços que só alcançam a própria máquina; o emulador Android chama o computador de 10.0.2.2.
const LOCAL_HTTP = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|\?|$)/;

/** HTTP sem criptografia só vale em desenvolvimento e sem sair da máquina (ambiente local). */
export function isLocalDevUrl(url: string): boolean {
  return __DEV__ && LOCAL_HTTP.test(url);
}

export function isSecureUrl(url: string): boolean {
  return url.startsWith('https://') || isLocalDevUrl(url);
}
