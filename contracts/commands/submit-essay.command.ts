export type SubmitEssayPayload = {
  essayId: string; // UUID gerado no app, o mesmo usado no envio das páginas
  themeId: string; // UUID de um tema publicado
  pageCount: number; // de 1 ao máximo aceito pelo servidor; as páginas são 1..pageCount
};
