import { quotaPeriod, startOfNextPeriod } from '../../domain/essay/quota-period.ts';
import { isConsentValid } from '../consent-versions.ts';
import { ConsentRequired, EssayQuotaExceeded, EssaySubmissionLimitReached, PremiumRequired } from '../errors.ts';
import type { Tx } from '../ports/unit-of-work.port.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export type EssayRules = {
  /** Correções por mês (ESSAY_MONTHLY_LIMIT). */
  monthlyLimit: number;
  /** Envios aceitos em 24 horas, em qualquer estado. */
  dailyLimit: number;
  /** Envios por mês sem gastar a cota (ESSAY_MONTHLY_FAILED_LIMIT): a cota volta, mas a IA foi paga. */
  monthlyFailedLimit: number;
  /** Versão do consentimento exigida para enviar a foto ao provedor de IA. */
  consentVersion: string;
};

async function assertAllowed(tx: Tx, userId: string, now: Date, rules: EssayRules) {
  // O plano vem sempre do servidor; o app nunca informa se é Premium.
  if ((await tx.entitlements.get(userId, now)) !== 'PREMIUM') throw new PremiumRequired();
  if (!isConsentValid(await tx.consents.latest(userId, 'essay_ai'), rules.consentVersion)) throw new ConsentRequired();
}

async function assertSubmissionLimits(tx: Tx, userId: string, now: Date, rules: EssayRules) {
  // Conta também os que estão em processamento: qualquer um deles ainda pode devolver a cota.
  const unspent = await tx.essays.countUnspent(userId, quotaPeriod(now));
  if (unspent >= rules.monthlyFailedLimit) {
    throw new EssaySubmissionLimitReached({ failedLimit: rules.monthlyFailedLimit, resetsAt: startOfNextPeriod(now).toISOString() });
  }
  const recent = await tx.essays.countSince(userId, new Date(now.getTime() - DAY_MS));
  if (recent >= rules.dailyLimit) throw new EssaySubmissionLimitReached({ dailyLimit: rules.dailyLimit });
}

const quotaExceeded = (now: Date, limit: number) =>
  new EssayQuotaExceeded({ limit, used: limit, resetsAt: startOfNextPeriod(now).toISOString() });

/** Recusa cedo quem não poderia enviar, sem reservar nada. A decisão que vale é a de reserveEssaySlot. */
export async function assertCanSubmitEssay(tx: Tx, userId: string, now: Date, rules: EssayRules): Promise<void> {
  await assertAllowed(tx, userId, now, rules);
  const { used } = await tx.entitlements.essayQuotaUsage(userId, now);
  if (used >= rules.monthlyLimit) throw quotaExceeded(now, rules.monthlyLimit);
  await assertSubmissionLimits(tx, userId, now, rules);
}

/** Confere as regras e reserva uma correção na transação corrente; devolve o período da cota. */
export async function reserveEssaySlot(tx: Tx, userId: string, now: Date, rules: EssayRules): Promise<string> {
  await assertAllowed(tx, userId, now, rules);
  const period = quotaPeriod(now);
  if ((await tx.essayQuota.reserve(userId, period, rules.monthlyLimit)) === null) throw quotaExceeded(now, rules.monthlyLimit);
  // Depois da reserva: o bloqueio da linha da cota põe em fila os envios simultâneos do mesmo usuário.
  await assertSubmissionLimits(tx, userId, now, rules);
  return period;
}
