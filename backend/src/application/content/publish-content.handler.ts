import { coversPaper } from '../../domain/content/paper-coverage.ts';
import { assetIdsOf } from '../../domain/content/image.ts';
import { contentBlockers, questionBlockers } from '../../domain/content/release.ts';
import { InvalidCommand } from '../errors.ts';
import type {
  ContentAdminTx,
  ContentAdminUnitOfWork,
  ContentDraft,
  DraftQuestion,
  EssayThemeDraft,
  ExamPaperDraft,
  LoadedContent,
  QuestionToPublish,
} from '../ports/content-admin.port.ts';
import type { ContentImagePort } from '../ports/content-image.port.ts';
import { questionBlocks } from './question-blocks.ts';

type Deps = { uow: ContentAdminUnitOfWork; images: Pick<ContentImagePort, 'put'>; now: () => Date; newId: () => string };

export type HeldItem = { item: string; reasons: string[] };
export type PublishReport = {
  id: string;
  held: HeldItem[]; // ficou de fora, e por quê
  complete: boolean | null; // null para tema de redação
  published: number;
  recalculating: number; // simulados que serão corrigidos de novo
};

/**
 * Publica o que pode ser publicado do rascunho revisado e lista o que ficou de fora. As imagens saem
 * antes e fora da transação: se uma falhar, nada é publicado, e o que sobrar no armazenamento não é
 * servido.
 */
export function makePublishContentHandler(deps: Deps) {
  const eventOf = (aggregateId: string, aggregateVersion: number, at: Date, operationId: string) => ({
    eventId: deps.newId(),
    version: 1,
    occurredAt: at.toISOString(),
    aggregateId,
    aggregateVersion,
    correlationId: operationId,
    causationId: operationId,
  });

  return async ({ draft: { slug }, hash, images }: LoadedContent): Promise<PublishReport> => {
    const readyDraft = async (tx: ContentAdminTx): Promise<ContentDraft> => {
      const current = await tx.drafts.lock(slug);
      if (!current) throw new InvalidCommand(`${slug} ainda não foi importado`);
      if (current.publishedAt) throw new InvalidCommand('esta versão já foi publicada; importe uma versão nova');
      if (!current.reviewedBy) throw new InvalidCommand('falta a revisão de uma segunda pessoa');
      if (current.contentHash !== hash) throw new InvalidCommand('a pasta está diferente do rascunho revisado');
      return current.content;
    };

    for (const assetId of releasedAssetIds(await deps.uow.run(readyDraft))) {
      const bytes = images.get(assetId);
      if (!bytes) throw new InvalidCommand(`imagem ${assetId} ausente da pasta`);
      await deps.images.put(assetId, bytes);
    }

    return deps.uow.run(async (tx) => {
      const content = await readyDraft(tx);
      const at = deps.now();
      const report = content.kind === 'exam-paper' ? await publishPaper(tx, content, at) : await publishTheme(tx, content, at);
      await tx.drafts.markPublished(slug, at);
      return report;
    });
  };

  async function publishTheme(tx: ContentAdminTx, draft: EssayThemeDraft, at: Date): Promise<PublishReport> {
    const blockers = contentBlockers(draft);
    if (blockers.length > 0) throw new InvalidCommand(`nada a publicar: ${blockers.join('; ')}`);

    // Texto de apoio sem liberação não é copiado: a tela avisa e leva à prova oficial.
    const supportTexts = draft.supportTexts.map((t, i) => ({
      item: `texto de apoio ${i + 1}`,
      content: t.content,
      reasons: contentBlockers(t),
    }));
    const held = supportTexts.filter((t) => t.reasons.length > 0);

    const saved = await tx.library.saveTheme(
      {
        exam: draft.exam,
        year: draft.year,
        application: draft.application,
        position: draft.position,
        title: draft.title,
        genre: draft.genre,
        instructions: draft.instructions,
        supportTexts: supportTexts.filter((t) => t.reasons.length === 0).flatMap((t) => t.content),
        supportTextsOmitted: held.length > 0,
        sourceUrl: draft.sourceUrl,
        credit: draft.credit,
        version: draft.contentVersion,
      },
      at,
    );
    const operationId = deps.newId();
    await tx.outbox.add({
      ...eventOf(saved.id, saved.aggregateVersion, at, operationId),
      type: 'EssayThemePublished',
      payload: { themeId: saved.id },
    });
    return { id: saved.id, held: held.map(({ item, reasons }) => ({ item, reasons })), complete: null, published: 1, recalculating: 0 };
  }

  async function publishPaper(tx: ContentAdminTx, draft: ExamPaperDraft, at: Date): Promise<PublishReport> {
    // As questões são reconhecidas pelo número, que muda de um caderno para outro.
    const booklet = await tx.library.bookletOf(draft);
    if (booklet !== null && booklet !== draft.booklet) {
      throw new InvalidCommand(`a prova foi publicada pelo caderno "${booklet}"; use o mesmo caderno`);
    }

    const released: QuestionToPublish[] = [];
    const held: HeldItem[] = [];
    for (const question of draft.questions) {
      const reasons = blockersOf(question);
      if (reasons.length > 0 || !question.answerKey) {
        held.push({ item: `questão ${question.number}${question.foreignLanguage ? ` (${question.foreignLanguage})` : ''}`, reasons });
        continue;
      }
      const { subject, topic, answerKey } = question;
      released.push({ ...question, answerKey, topicId: subject && topic ? await tx.library.topicId(subject, topic) : null });
    }
    if (released.length === 0) throw new InvalidCommand(`nada a publicar: ${summary(held)}`);

    const complete = coversPaper(released, draft.questionCount, draft.foreignLanguages);
    const saved = await tx.library.savePaper(
      {
        exam: draft.exam,
        year: draft.year,
        application: draft.application,
        stage: draft.stage,
        booklet: draft.booklet,
        durationMinutes: draft.durationMinutes,
        questionCount: draft.questionCount,
        retrievedAt: new Date(draft.retrievedAt),
        version: draft.contentVersion,
        complete,
      },
      at,
    );
    const { correctOptionChanged } = await tx.library.replaceQuestions(saved.id, released, at);

    const operationId = deps.newId();
    await tx.outbox.add({
      ...eventOf(saved.id, saved.aggregateVersion, at, operationId),
      type: 'ExamPaperPublished',
      payload: { paperId: saved.id },
    });

    // Gabarito corrigido: os simulados concluídos voltam à fila de correção. O evento é próprio, porque a
    // conclusão acontece uma vez só. O Worker refaz a conta e só avisa o aluno quando o resultado muda.
    const outdated = correctOptionChanged ? await tx.library.completedMockExams(saved.id) : [];
    for (const { id, userId, version } of outdated) {
      await tx.outbox.add({ ...eventOf(id, version, at, operationId), type: 'MockExamRegradeRequested', payload: { mockExamId: id, userId } });
    }
    return { id: saved.id, held, complete, published: released.length, recalculating: outdated.length };
  }
}

const blockersOf = (q: DraftQuestion) => questionBlockers({ licenseStatus: q.licenseStatus, hasAnswerKey: q.answerKey !== null });

/** Só as imagens do que vai ser publicado: a de um item sem liberação não sai da pasta. */
function releasedAssetIds(draft: ContentDraft): string[] {
  if (draft.kind === 'exam-paper') {
    const released = draft.questions.filter((q) => blockersOf(q).length === 0);
    return assetIdsOf(released.flatMap((q) => questionBlocks(q, q.explanation?.content ?? null)));
  }
  if (contentBlockers(draft).length > 0) return [];
  return assetIdsOf([...draft.instructions, ...draft.supportTexts.filter((t) => contentBlockers(t).length === 0).flatMap((t) => t.content)]);
}

function summary(held: HeldItem[]): string {
  const counts = new Map<string, number>();
  for (const reason of held.flatMap((h) => h.reasons)) counts.set(reason, (counts.get(reason) ?? 0) + 1);
  return [...counts].map(([reason, n]) => `${reason} (${n} ${n === 1 ? 'questão' : 'questões'})`).join('; ') || 'nenhuma questão no arquivo';
}
