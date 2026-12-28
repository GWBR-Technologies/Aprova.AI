type Numbered = { number: number; foreignLanguage: string | null };

/**
 * A prova está completa quando o aluno encontra todas as questões qualquer que seja a língua
 * escolhida: as de inglês e de espanhol têm a mesma numeração.
 */
export function coversPaper(questions: Numbered[], questionCount: number, foreignLanguages: string[]): boolean {
  const choices = foreignLanguages.length > 0 ? foreignLanguages : [null];
  return choices.every((language) => new Set(questions.filter((q) => appliesTo(q, language)).map((q) => q.number)).size === questionCount);
}

/** Questões sem língua valem para todos. */
export const appliesTo = (question: { foreignLanguage: string | null }, chosen: string | null): boolean =>
  question.foreignLanguage === null || question.foreignLanguage === chosen;
