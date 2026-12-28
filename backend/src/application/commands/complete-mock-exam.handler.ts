import { appliesTo } from '../../domain/content/paper-coverage.ts';
import { InvalidCommand } from '../errors.ts';
import type { Tx, UnitOfWork } from '../ports/unit-of-work.port.ts';
import { acceptCommand } from './accept-command.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { CompleteMockExamPayload } from '@contracts/commands/complete-mock-exam.command.ts';

type Deps = { uow: UnitOfWork; now: () => Date; newId: () => string };

export function makeCompleteMockExamHandler(deps: Deps) {
  return (userId: string, cmd: CommandEnvelope<CompleteMockExamPayload>) =>
    deps.uow.run((tx) => {
      const now = deps.now();
      const { mockExamId } = cmd.payload;
      return acceptCommand(tx, userId, cmd, 'CompleteMockExam', now, async () => {
        await assertAnswersFitPaper(tx, cmd.payload);
        const created = await tx.mockExams.insert({ id: mockExamId, userId, commandId: cmd.commandId, payload: cmd.payload });
        if (!created) throw new InvalidCommand('mockExamId já usado por outro comando');
        await tx.outbox.add({
          eventId: deps.newId(),
          type: 'MockExamCompleted',
          version: 1,
          occurredAt: now.toISOString(),
          aggregateId: mockExamId,
          aggregateVersion: 1,
          correlationId: cmd.commandId,
          causationId: cmd.commandId,
          payload: { mockExamId, userId },
        });
      });
    });
}

/**
 * Aceita prova retirada e questão que saiu numa versão nova: o aluno pode ter feito o simulado
 * offline, antes da mudança, e não perde o resultado por isso.
 */
async function assertAnswersFitPaper(tx: Tx, { paperId, foreignLanguage, answers }: CompleteMockExamPayload) {
  const questions = new Map((await tx.examPapers.gradableQuestions(paperId)).map((q) => [q.id, q]));
  if (questions.size === 0) throw new InvalidCommand('prova inexistente');

  const languages = new Set([...questions.values()].flatMap((q) => q.foreignLanguage ?? []));
  const validLanguage = foreignLanguage === null ? languages.size === 0 : languages.has(foreignLanguage);
  if (!validLanguage) throw new InvalidCommand('língua estrangeira ausente ou que não existe na prova');

  const fits = answers.every(({ questionId }) => {
    const question = questions.get(questionId);
    return question !== undefined && appliesTo(question, foreignLanguage);
  });
  if (!fits) throw new InvalidCommand('há resposta de questão que não é desta prova ou desta língua');
}
