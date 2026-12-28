/**
 * POST /v1/commands/refresh-entitlements: pede que o servidor leia a assinatura no provedor, depois de
 * comprar ou restaurar. `202`. Não leva dados: a conta vem do token.
 */
export type RefreshEntitlementsPayload = Record<string, never>;
