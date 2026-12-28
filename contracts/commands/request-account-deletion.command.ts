/** O pedido não pode ser desfeito. O app confirma com o aluno antes de enviá-lo. */
export type RequestAccountDeletionPayload = {
  /**
   * Só para quem entrou com a Apple: o `authorizationCode` de um login refeito na confirmação, usado
   * para revogar o acesso do app. É opcional: sem ele a conta é excluída do mesmo jeito, e o app
   * orienta o aluno a revogar o acesso nos ajustes da conta Apple.
   */
  appleAuthorizationCode?: string;
};
