// Deixa o pacote de questões em assets/content/, de onde o app o importa. Roda no postinstall, antes do typecheck,
// dos testes e do bundle. O pacote nunca vai para o repositório: vem de um lugar privado ou, sem ele, fica vazio.
//
//   CONTENT_PACK_URL   endereço https do pacote (segredo; é o que o EAS usa)
//   CONTENT_PACK_FILE  caminho de um pacote na máquina
//
// Ver docs/IMPLEMENTACAO-DEVOPS.md, §12.5.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const EMPTY = { schemaVersion: 1, revision: 0, generatedAt: '1970-01-01T00:00:00.000Z', papers: [], questions: [], topics: [] };
const DOWNLOAD_TIMEOUT_MS = 120_000;

/** Confere só o que impediria o app de ler o pacote; o conteúdo é responsabilidade de quem o gera. */
export function parsePack(text) {
  let pack;
  try {
    pack = JSON.parse(text);
  } catch {
    throw new Error('o pacote não é um JSON válido');
  }
  if (pack?.schemaVersion !== 1) throw new Error('schemaVersion diferente de 1: o app deste commit não lê esse formato');
  if (!Number.isInteger(pack.revision) || pack.revision < 0) throw new Error('revision precisa ser um inteiro a partir de 0');
  for (const list of ['papers', 'questions', 'topics']) {
    if (!Array.isArray(pack[list])) throw new Error(`falta a lista ${list}`);
  }
  return pack;
}

const isSecure = (url) => url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname);

/** O endereço é um segredo: nenhuma mensagem daqui o repete. */
async function download(address) {
  const url = URL.parse(address);
  if (!url || !isSecure(url)) throw new Error('CONTENT_PACK_URL precisa ser um endereço https');
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  } catch (error) {
    throw new Error(`o download do pacote falhou (${error.cause?.code ?? error.name})`);
  }
  if (!isSecure(new URL(response.url))) throw new Error('o download foi redirecionado para um endereço sem https');
  if (!response.ok) throw new Error(`o download do pacote respondeu ${response.status}`);
  return response.text();
}

/** Grava pack.json e revision.json sob `root` e devolve o pacote gravado. */
export async function preparePack({ root, env }) {
  const folder = path.join(root, 'assets', 'content');
  const packFile = path.join(folder, 'pack.json');
  const file = env.CONTENT_PACK_FILE;
  const url = env.CONTENT_PACK_URL;
  if (file && url) throw new Error('defina só uma: CONTENT_PACK_FILE ou CONTENT_PACK_URL');

  // Sem origem configurada, o pacote que já está na máquina continua valendo.
  let text;
  if (url) text = await download(url);
  else if (file) text = readFileSync(file, 'utf8');
  else text = existsSync(packFile) ? readFileSync(packFile, 'utf8') : JSON.stringify(EMPTY);

  const pack = parsePack(text);
  mkdirSync(folder, { recursive: true });
  writeFileSync(packFile, text);
  // O app lê só este para saber se precisa importar o pacote.
  writeFileSync(path.join(folder, 'revision.json'), JSON.stringify({ schemaVersion: 1, revision: pack.revision }));
  return pack;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  try {
    const { revision, questions } = await preparePack({ root, env: process.env });
    console.log(`pacote de questões: revisão ${revision}, ${questions.length} questões`);
  } catch (error) {
    // Com uma origem configurada, o build falha: melhor que publicar o app vazio sem ninguém notar.
    console.error(`pacote de questões: ${error.message}`);
    process.exit(1);
  }
}
