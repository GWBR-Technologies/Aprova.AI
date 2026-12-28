type KeyedQuestion<Area, Option> = {
  id: string;
  number: number;
  area: Area;
  correctOption: Option | null; // nulo: questão anulada
  answerKeyVersion: number;
};

// Na Fuvest, quem fez a prova recebe o ponto da questão anulada; nos demais, ela sai do total.
const ANNULLED_COUNTS_AS_CORRECT = new Set(['fuvest']);

/** Correção por número de acertos. Questão em branco conta como erro. */
export function gradeMockExam<Area extends string, Option extends string>(input: {
  exam: string;
  questions: KeyedQuestion<Area, Option>[]; // só as da língua escolhida
  selected: Map<string, Option | null>;
}) {
  const areas = new Map<Area, { correct: number; total: number }>();
  const annulled: { questionId: string; number: number }[] = [];
  const wrong: { questionId: string; number: number; selectedOption: Option | null; correctOption: Option; answerKeyVersion: number }[] = [];

  const count = (area: Area, correct: boolean) => {
    const current = areas.get(area) ?? { correct: 0, total: 0 };
    areas.set(area, { correct: current.correct + (correct ? 1 : 0), total: current.total + 1 });
  };

  for (const { id, number, area, correctOption, answerKeyVersion } of input.questions.toSorted((a, b) => a.number - b.number)) {
    if (correctOption === null) {
      annulled.push({ questionId: id, number });
      if (ANNULLED_COUNTS_AS_CORRECT.has(input.exam)) count(area, true);
      continue;
    }
    const selectedOption = input.selected.get(id) ?? null;
    const isCorrect = selectedOption === correctOption;
    count(area, isCorrect);
    if (!isCorrect) wrong.push({ questionId: id, number, selectedOption, correctOption, answerKeyVersion });
  }

  const byArea = [...areas].map(([area, score]) => ({ area, ...score }));
  return {
    correct: byArea.reduce((sum, a) => sum + a.correct, 0),
    total: byArea.reduce((sum, a) => sum + a.total, 0),
    byArea,
    annulled,
    wrong,
  };
}
