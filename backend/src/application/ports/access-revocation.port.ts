/**
 * Revoga o acesso do app no provedor de login durante a exclusão da conta. Hoje só a Apple precisa
 * disso (TN3194). O código vale uma única vez, então a troca é um passo à parte: o token obtido é
 * guardado antes da revogação e permite tentá-la de novo. O código também vence em poucos minutos: ao
 * ligar a Apple, a troca precisa sair da fila, que pode atrasar.
 */
export interface AccessRevocationPort {
  /** Troca o código de autorização por um token que pode ser revogado. */
  exchange(authorizationCode: string): Promise<string>;
  revoke(token: string): Promise<void>;
}

/** O provedor recusou o código ou o token: tentar de novo não adianta. As outras falhas são transitórias. */
export class AccessRevocationRejected extends Error {}
