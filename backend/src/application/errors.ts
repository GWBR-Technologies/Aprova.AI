import type { EssayPagesMissingDetails, EssayQuotaExceededDetails, EssaySubmissionLimitDetails } from '@contracts/api-error.ts';
import type { FeedbackLimitDetails } from '@contracts/commands/submit-feedback.command.ts';

// Erros de regra que a camada api traduz para o ApiError do §1.7. Lançá-los dentro de
// UnitOfWork.run desfaz a transação inteira, inclusive a reivindicação do commandId.

export class PremiumRequired extends Error {
  constructor() {
    super('Plano Premium necessário');
  }
}

/** Falta o aceite vigente da versão atual para enviar a redação ao provedor de IA. */
export class ConsentRequired extends Error {
  constructor() {
    super('Consentimento necessário');
  }
}

export class EssayQuotaExceeded extends Error {
  readonly details: EssayQuotaExceededDetails;

  constructor(details: EssayQuotaExceededDetails) {
    super('Cota mensal de correções esgotada');
    this.details = details;
  }
}

export class EssaySubmissionLimitReached extends Error {
  readonly details: EssaySubmissionLimitDetails;

  constructor(details: EssaySubmissionLimitDetails) {
    super('Limite de envios de redação atingido');
    this.details = details;
  }
}

export class FeedbackLimitReached extends Error {
  readonly details: FeedbackLimitDetails;

  constructor(details: FeedbackLimitDetails) {
    super('Limite diário de relatos atingido');
    this.details = details;
  }
}

export class RefreshLimitReached extends Error {
  constructor() {
    super('Limite de pedidos de atualização da assinatura atingido');
  }
}

export class EssayPagesMissing extends Error {
  readonly details: EssayPagesMissingDetails;

  constructor(details: EssayPagesMissingDetails) {
    super('Páginas da redação não encontradas no armazenamento');
    this.details = details;
  }
}

export class CommandIdConflict extends Error {
  constructor() {
    super('commandId reutilizado com payload diferente');
  }
}

export class NotFound extends Error {
  constructor() {
    super('Recurso não encontrado');
  }
}

export class Unauthenticated extends Error {
  constructor() {
    super('Credencial ausente, inválida ou expirada');
  }
}

/** Login ou renovação de uma conta cuja exclusão ainda não terminou. */
export class AccountDeleting extends Error {
  constructor() {
    super('Conta em exclusão');
  }
}

/** Login que pediu para não criar conta, com uma identidade que não tem uma. */
export class AccountNotFound extends Error {
  constructor() {
    super('Conta não encontrada');
  }
}

/** Comando válido no formato, mas incoerente com o estado (por exemplo, essayId já usado). */
export class InvalidCommand extends Error {}
