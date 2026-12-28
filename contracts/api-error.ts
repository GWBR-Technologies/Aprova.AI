export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'PREMIUM_REQUIRED'
  | 'ACCOUNT_DELETING' // login ou renovação de uma conta cuja exclusão ainda não terminou
  | 'ACCOUNT_NOT_FOUND' // só no login com createIfMissing: false
  | 'CONSENT_REQUIRED'
  | 'ESSAY_QUOTA_EXCEEDED'
  | 'ESSAY_PAGES_MISSING'
  | 'NOT_FOUND'
  | 'COMMAND_ID_CONFLICT'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'SERVICE_UNAVAILABLE';

export type ApiError = {
  code: ErrorCode;
  message: string; // texto compreensível para o aluno
  correlationId: string; // igual ao commandId quando houver
  details?: Record<string, unknown>;
};

export type EssayQuotaExceededDetails = {
  limit: number;
  used: number;
  resetsAt: string; // ISO 8601 em UTC
};

/** O app reenvia as páginas indicadas e envia um comando novo. */
export type EssayPagesMissingDetails = {
  missingPages: number[];
};

/** Acompanha RATE_LIMITED quando o motivo é um limite de envios de redação, e não de requisições. */
export type EssaySubmissionLimitDetails =
  | { dailyLimit: number } // envios nas últimas 24 horas
  | { failedLimit: number; resetsAt: string }; // envios do mês que não gastaram a cota; ISO 8601 em UTC
