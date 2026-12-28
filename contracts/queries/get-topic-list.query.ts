/** Temas com pelo menos uma questão disponível para treino no vestibular pedido. */
export type TopicListView = {
  items: { topicId: string; subject: string; name: string }[];
  asOf: string; // ISO 8601 em UTC
};
