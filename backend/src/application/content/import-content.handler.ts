import { InvalidCommand } from '../errors.ts';
import type { ContentAdminUnitOfWork, ContentDraft, LoadedContent } from '../ports/content-admin.port.ts';

type Deps = { uow: ContentAdminUnitOfWork; now: () => Date };

/** Grava o conteúdo como rascunho. Nada do que o aluno vê muda aqui. */
export function makeImportContentHandler({ uow, now }: Deps) {
  return (loaded: LoadedContent, by: string): Promise<'unchanged' | 'saved'> =>
    uow.run(async (tx) => {
      const { draft, hash } = loaded;
      const current = await tx.drafts.lock(draft.slug);
      if (current?.contentHash === hash) return 'unchanged';

      if (current) {
        const { contentVersion } = current.content;
        const minimum = current.publishedAt ? contentVersion + 1 : contentVersion;
        if (draft.contentVersion < minimum) {
          throw new InvalidCommand(`contentVersion precisa ser pelo menos ${minimum}: a versão ${contentVersion} já foi ${current.publishedAt ? 'publicada' : 'importada'}`);
        }
      }

      const unknown = [];
      for (const { subject, topic } of topicsOf(draft)) {
        if (!(await tx.library.topicId(subject, topic))) unknown.push(`${subject} / ${topic}`);
      }
      if (unknown.length > 0) throw new InvalidCommand(`temas de estudo fora da lista: ${unknown.join('; ')}`);

      await tx.drafts.save(loaded, by, now());
      return 'saved';
    });
}

function topicsOf(draft: ContentDraft) {
  if (draft.kind !== 'exam-paper') return [];
  const topics = draft.questions.flatMap(({ subject, topic }) => (subject && topic ? [{ subject, topic }] : []));
  return [...new Map(topics.map((t) => [JSON.stringify(t), t])).values()];
}
