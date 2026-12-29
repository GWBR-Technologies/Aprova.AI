// O que o ambiente local precisa saber do Xcode e dos simuladores. Só lê a saída dos comandos: quem os chama é o app.mjs.

/** Versão a partir de `xcodebuild -version`, ou null sem Xcode. */
export function parseXcode(output) {
  const found = output?.match(/Xcode (\d+)(?:\.(\d+))?/);
  return found ? { major: Number(found[1]), minor: Number(found[2] ?? 0) } : null;
}

/**
 * UDID de um iPhone com o iOS da mesma linha do Xcode, de preferência um que já esteja aberto. Com dois Xcodes
 * instalados, o Expo pegaria o último usado, que pode ser do outro, e o build não o aceitaria.
 */
export function pickIphone(devicesJson, xcode) {
  if (!devicesJson || !xcode) return null;
  const iphones = Object.entries(JSON.parse(devicesJson).devices)
    .filter(([runtime]) => runtime.includes(`.iOS-${xcode.major}-`))
    .flatMap(([, devices]) => devices)
    .filter(({ name }) => name.startsWith('iPhone'));
  return (iphones.find(({ state }) => state === 'Booted') ?? iphones.at(-1))?.udid ?? null;
}

/** Por que este Xcode não serve para o app, ou null se serve. */
export function xcodeProblem({ xcode, hasSceneSupport, simulatorApp }) {
  const name = `Xcode ${xcode.major}.${xcode.minor}`;
  if (xcode.major < 26 || (xcode.major === 26 && xcode.minor < 4)) return `O app pede o Xcode 26.4 ou mais novo, e o instalado é o ${name}.`;
  if (xcode.major < 27) return null;
  // O Expo 57 só abre no iOS 27 com o ciclo de vida por cenas.
  if (!hasSceneSupport) return `O app ainda não abre com o ${name}.`;
  // https://github.com/expo/expo/issues/52721: o macOS responde "Xcode" quando o Expo pergunta pelo Simulator, e ele desiste.
  if (simulatorApp === 'com.apple.dt.Xcode') return `O Expo ainda não reconhece o simulador do ${name} neste Mac.`;
  return null;
}
