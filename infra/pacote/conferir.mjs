// Falha se um pacote de questões estiver no Git. O repositório é público, e o que entra nele não sai do histórico.
//
//   node infra/pacote/conferir.mjs            todos os arquivos rastreados (CI)
//   node infra/pacote/conferir.mjs --staged   só o que vai no próximo commit (hook em infra/pacote/hooks)
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GENERATED = ['assets/content/pack.json', 'assets/content/revision.json'];

/** O pacote do app (schemaVersion) ou a pasta de carga do acervo (contentVersion), com questões dentro. */
export function looksLikeContent(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return false;
  }
  const versioned = data?.schemaVersion !== undefined || data?.contentVersion !== undefined;
  return versioned && Array.isArray(data.questions) && data.questions.length > 0;
}

export function findContent({ root, staged }) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const list = staged ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'] : ['ls-files', '-z'];
  const problems = [];
  for (const file of git(...list).split('\0').filter(Boolean)) {
    if (GENERATED.includes(file)) problems.push(`${file}: é gerado no build e não entra no Git`);
    // `:arquivo` é a versão que está no índice, a que vai para o commit.
    else if (file.endsWith('.json') && looksLikeContent(git('show', `:${file}`))) problems.push(`${file}: parece conteúdo de prova`);
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = findContent({ root: process.cwd(), staged: process.argv.includes('--staged') });
  if (problems.length > 0) {
    console.error(['Conteúdo de prova não pode ir para o repositório:', ...problems].join('\n  '));
    process.exit(1);
  }
}
