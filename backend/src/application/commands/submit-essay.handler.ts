import { rubricFor } from '../../domain/essay/rubric.ts';
import { requireActiveAccount } from '../account/require-active-account.ts';
import { EssayPagesMissing, InvalidCommand } from '../errors.ts';
import { type EssayImagePort, essayPages } from '../ports/essay-image.port.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { acceptCommand, type CommandResult } from './accept-command.ts';
import { assertCanSubmitEssay, type EssayRules, reserveEssaySlot } from './essay-submission-rules.ts';

import type { CommandEnvelope } from '@contracts/commands/command-envelope.ts';
import type { SubmitEssayPayload } from '@contracts/commands/submit-essay.command.ts';

type Deps = {
  uow: UnitOfWork;
  images: EssayImagePort;
  now: () => Date;
  newId: () => string;
  rules: EssayRules;
  maxImageBytes: number;
};

/**
 * Confere as páginas no armazenamento fora de transação, para não segurar conexão do banco, e depois
 * valida tema, plano e cota e grava tudo numa única transação (§7 do guia). Qualquer recusa desfaz
 * tudo, inclusive a reivindicação do commandId, então nada é gravado e a cota não é consumida.
 */
export function makeSubmitEssayHandler(deps: Deps) {
  async function missingPages(userId: string, essayId: string, pageCount: number) {
    const pages = essayPages(userId, essayId, pageCount);
    const sizes = await Promise.all(pages.map((page) => deps.images.sizeOf(page)));
    return pages.flatMap(({ page }, i) => {
      const size = sizes[i];
      return typeof size === 'number' && size > 0 && size <= deps.maxImageBytes ? [] : [page];
    });
  }

  return async (userId: string, cmd: CommandEnvelope<SubmitEssayPayload>): Promise<CommandResult> => {
    const now = deps.now();
    const { essayId, themeId, pageCount } = cmd.payload;

    // Um reenvio responde antes de olhar o armazenamento: as imagens podem já ter sido apagadas.
    const previous = await deps.uow.run(async (tx) => {
      await requireActiveAccount(tx, userId);
      const accepted = await tx.commandLog.find(userId, cmd, 'SubmitEssay');
      if (!accepted) await assertCanSubmitEssay(tx, userId, now, deps.rules);
      return accepted;
    });
    if (previous) return { accepted: previous, replayed: true };

    const missing = await missingPages(userId, essayId, pageCount);
    if (missing.length > 0) throw new EssayPagesMissing({ missingPages: missing });

    return deps.uow.run((tx) =>
      acceptCommand(tx, userId, cmd, 'SubmitEssay', now, async () => {
        const theme = await tx.essayThemes.findPublished(themeId);
        if (!theme) throw new InvalidCommand('Tema inexistente ou não publicado');
        if (!rubricFor(theme.exam)) throw new InvalidCommand('Vestibular sem rubrica de correção');

        const quotaPeriod = await reserveEssaySlot(tx, userId, now, deps.rules);
        const created = await tx.essays.insert({
          id: essayId,
          userId,
          commandId: cmd.commandId,
          themeId,
          themeVersion: theme.version,
          pageCount,
          quotaPeriod,
          // O envio pode ter esperado a conexão voltar: vale o dia em que o aluno mandou.
          submittedAt: new Date(Math.min(Date.parse(cmd.issuedAt), now.getTime())),
        });
        if (!created) throw new InvalidCommand('essayId já usado por outro comando');

        // O evento leva só identificadores: imagens e texto não passam pelo Redis nem pelos logs de fila.
        await tx.outbox.add({
          eventId: deps.newId(),
          type: 'EssaySubmitted',
          version: 1,
          occurredAt: now.toISOString(),
          aggregateId: essayId,
          aggregateVersion: 1,
          correlationId: cmd.commandId,
          causationId: cmd.commandId,
          payload: { essayId, userId },
        });
      }),
    );
  };
}
