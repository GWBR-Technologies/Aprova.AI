type Block = { kind: string };

const LICENSE = 'licença não liberada';
const IMAGE = 'tem imagem, e ainda não há armazenamento para as imagens das provas';

/** Por que um texto não pode ser publicado; lista vazia quando pode. */
export function contentBlockers(item: { licenseStatus: string; blocks: Block[] }): string[] {
  const blockers = [];
  if (item.licenseStatus !== 'cleared') blockers.push(LICENSE);
  if (item.blocks.some((b) => b.kind === 'image')) blockers.push(IMAGE);
  return blockers;
}

/** Explicação e tema ausentes não impedem a publicação. */
export function questionBlockers(question: { licenseStatus: string; blocks: Block[]; hasAnswerKey: boolean }): string[] {
  return [...contentBlockers(question), ...(question.hasAnswerKey ? [] : ['sem gabarito'])];
}
