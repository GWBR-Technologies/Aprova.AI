import { requireActiveAccount } from '../account/require-active-account.ts';
import { InvalidCommand } from '../errors.ts';
import type { EssayImagePort } from '../ports/essay-image.port.ts';
import type { UnitOfWork } from '../ports/unit-of-work.port.ts';
import { assertCanSubmitEssay, type EssayRules } from './essay-submission-rules.ts';

import type { CreateEssayUploadRequest, EssayUploadTicket } from '@contracts/uploads/essay-upload.ts';

type Deps = {
  uow: UnitOfWork;
  images: EssayImagePort;
  now: () => Date;
  rules: EssayRules;
  ttlMs: number;
};

/**
 * Autoriza o envio de uma página direto ao armazenamento. Não grava nada nem reserva cota: só evita
 * que o aluno envie fotos que não poderiam ser corrigidas. Pedir de novo a mesma página é seguro,
 * porque o envio sobrescreve o mesmo objeto.
 */
export function makeCreateEssayUploadHandler(deps: Deps) {
  return async (userId: string, { essayId, page, sizeBytes }: CreateEssayUploadRequest): Promise<EssayUploadTicket> => {
    const now = deps.now();
    await deps.uow.run(async (tx) => {
      await requireActiveAccount(tx, userId);
      // O essayId de outro usuário não é denunciado aqui: a chave assinada é sempre a de quem pediu.
      const essay = await tx.essays.find(essayId);
      if (essay && essay.userId === userId) throw new InvalidCommand('Redação já enviada');
      await assertCanSubmitEssay(tx, userId, now, deps.rules);
    });

    const expiresAt = new Date(now.getTime() + deps.ttlMs);
    const form = await deps.images.signUpload({ userId, essayId, page }, { sizeBytes, expiresAt });
    return { ...form, expiresAt: expiresAt.toISOString() };
  };
}
