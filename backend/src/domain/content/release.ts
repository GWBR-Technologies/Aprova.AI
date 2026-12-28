/** Por que um texto não pode ser publicado; lista vazia quando pode. */
export function contentBlockers(item: { licenseStatus: string }): string[] {
  return item.licenseStatus === 'cleared' ? [] : ['licença não liberada'];
}

/** Explicação e tema ausentes não impedem a publicação. */
export function questionBlockers(question: { licenseStatus: string; hasAnswerKey: boolean }): string[] {
  return [...contentBlockers(question), ...(question.hasAnswerKey ? [] : ['sem gabarito'])];
}
