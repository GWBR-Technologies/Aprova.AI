import * as Crypto from 'expo-crypto';

import type { CommandEnvelope } from '@contracts/commands/command-envelope';

import { newCommand } from '@/core/outbox/commands';
import type { EssayDraft } from '@/core/outbox/essay-submission';
import { enqueueCommand } from '@/core/outbox/instance';

/**
 * Grava o envio no outbox local; as páginas, o comando e o `202` são responsabilidade do outbox. A
 * tela só mostra a confirmação de recebimento depois do `202`, nunca ao tocar no botão.
 */
export async function submitEssay(userId: string, { themeId, photos }: { themeId: string; photos: string[] }) {
  const command = newCommand<EssayDraft>({ essayId: Crypto.randomUUID(), themeId, pageCount: photos.length, photos });
  await enqueueCommand({ userId, route: 'submit-essay', resourceId: command.payload.essayId, command });
  return { commandId: command.commandId, essayId: command.payload.essayId };
}

/** Tema e fotos de um envio ainda guardado no aparelho. */
export function readEssayDraft(body: string | null): { themeId: string; photos: string[] } | null {
  if (!body) return null;
  try {
    const { payload } = JSON.parse(body) as CommandEnvelope<Partial<EssayDraft>>;
    if (typeof payload?.themeId !== 'string' || !Array.isArray(payload.photos)) return null;
    return { themeId: payload.themeId, photos: payload.photos };
  } catch {
    return null;
  }
}
