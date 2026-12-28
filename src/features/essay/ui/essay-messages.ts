import { formatDayMonth } from '@/hooks/format-day-month';

import type { EssayFailureReason, EssayScreenState, QueueReason } from '../queries/essay.mapper';

export const RECEIVED_MESSAGE = 'Redação recebida com sucesso!';

export type FailureCopy = {
  message: string;
  /**
   * O que a tela oferece: rever o envio guardado no aparelho, autorizar o uso de IA antes de
   * reenviá-lo, tirar outra foto, ou nada.
   */
  action: 'review' | 'consent' | 'retake' | null;
};

/**
 * Mensagens por código (§12.2 do guia). Nunca mostram identificadores, tokens, payloads nem texto
 * do provedor de IA; `resetsAt` vem do servidor.
 */
export function failureCopy(reason: EssayFailureReason, quotaLimit: number | null, resetsAt: string | null): FailureCopy {
  const renewal = resetsAt ? ` Renova em ${formatDayMonth(resetsAt)}.` : '';
  switch (reason) {
    case 'VALIDATION_FAILED':
      return { message: 'Não foi possível enviar. Confira as fotos e tente de novo.', action: 'review' };
    case 'UNAUTHENTICATED':
      return { message: 'Sua sessão terminou. Entre de novo para continuar.', action: null };
    case 'ACCOUNT_DELETING':
      return { message: 'Esta conta está sendo excluída.', action: null };
    case 'PREMIUM_REQUIRED':
      return { message: 'A correção de redação é um recurso Premium.', action: 'review' };
    case 'CONSENT_REQUIRED':
      return { message: 'Para enviar, autorize o uso de inteligência artificial.', action: 'consent' };
    case 'ESSAY_QUOTA_EXCEEDED': {
      const used = quotaLimit === null ? 'as correções' : `as ${quotaLimit} correções`;
      return { message: `Você usou ${used} deste mês.${renewal}`, action: 'review' };
    }
    case 'ESSAY_DAILY_LIMIT':
      return {
        message: 'Você atingiu o limite de envios nas últimas 24 horas. Suas fotos estão guardadas: tente mais tarde.',
        action: 'review',
      };
    case 'ESSAY_FAILED_LIMIT':
      return {
        message: `Você atingiu o limite do mês de envios que não puderam ser corrigidos.${renewal}`,
        action: 'review',
      };
    case 'RATE_LIMITED':
    case 'SERVICE_UNAVAILABLE':
    case 'INTERNAL_ERROR':
      return { message: 'Estamos com instabilidade. Vamos tentar de novo automaticamente.', action: null };
    case 'PHOTO_MISSING':
      return { message: 'As fotos deste envio não estão mais no aparelho. Fotografe de novo.', action: 'retake' };
    case 'IMAGE_UNREADABLE':
      return { message: 'Não conseguimos ler a folha. Fotografe de novo, com boa luz.', action: 'retake' };
    case 'NO_ESSAY_TEXT':
      return { message: 'Não encontramos texto na foto. Fotografe a folha da sua redação.', action: 'retake' };
    // Não é problema da foto; a tela da foto pede o aceite antes de fotografar.
    case 'CONSENT_REVOKED':
      return {
        message:
          'A correção parou porque a autorização da IA foi retirada, sem gastar sua cota. Para enviar de novo, autorize e fotografe a redação outra vez.',
        action: 'retake',
      };
    case 'CORRECTION_FAILED':
      return { message: 'Não conseguimos corrigir sua redação. Você pode enviar de novo.', action: 'retake' };
    // O que não tem texto próprio, inclusive códigos que não chegam a um envio, como os do login.
    case 'ESSAY_PAGES_MISSING':
    case 'NOT_FOUND':
    case 'COMMAND_ID_CONFLICT':
    case 'UNKNOWN':
    default:
      return { message: 'Algo deu errado ao enviar. Tente novamente.', action: 'review' };
  }
}

const QUEUE_MESSAGES: Record<QueueReason, string> = {
  waiting: 'Guardada neste aparelho. Aguardando o envio.',
  offline: 'Sem conexão no momento. Enviaremos assim que houver internet.',
  unavailable: 'O envio está indisponível no momento. Suas fotos ficam neste aparelho e vamos tentar de novo.',
};

/** Texto de cada estado (§6.5); todo estado é comunicado por texto, nunca só por cor. */
export function stateMessage(state: Exclude<EssayScreenState, { kind: 'failed' }>): string {
  switch (state.kind) {
    case 'loading':
      return 'Carregando…';
    case 'not-found':
      return 'Não encontramos esta redação.';
    case 'queued-locally':
      return QUEUE_MESSAGES[state.reason];
    case 'sending':
      return 'Enviando…';
    case 'received':
      return RECEIVED_MESSAGE;
    case 'processing':
      return state.stalled
        ? 'Ainda estamos processando. Avisaremos quando terminar.'
        : 'Estamos corrigindo sua redação. Avisaremos quando terminar.';
    case 'completed':
      return 'Correção concluída.';
  }
}
