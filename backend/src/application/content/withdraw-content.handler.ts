import { InvalidCommand } from '../errors.ts';
import type { ContentAdminUnitOfWork } from '../ports/content-admin.port.ts';

type Deps = { uow: ContentAdminUnitOfWork; now: () => Date; newId: () => string };

/** Tira a prova ou o tema das consultas. As respostas e os resultados dos alunos ficam. */
export function makeWithdrawContentHandler(deps: Deps) {
  return (slug: string): Promise<'unchanged' | 'withdrawn'> =>
    deps.uow.run(async (tx) => {
      const current = await tx.drafts.lock(slug);
      if (!current) throw new InvalidCommand(`${slug} nunca foi importado`);
      const at = deps.now();
      const withdrawn = await tx.library.withdraw(current.content, at);
      if (!withdrawn) return 'unchanged';

      const { id, aggregateVersion } = withdrawn;
      const operationId = deps.newId();
      const event = {
        eventId: deps.newId(),
        version: 1,
        occurredAt: at.toISOString(),
        aggregateId: id,
        aggregateVersion,
        correlationId: operationId,
        causationId: operationId,
      };
      await tx.outbox.add(
        current.content.kind === 'exam-paper'
          ? { ...event, type: 'ExamPaperWithdrawn', payload: { paperId: id } }
          : { ...event, type: 'EssayThemeWithdrawn', payload: { themeId: id } },
      );
      return 'withdrawn';
    });
}
