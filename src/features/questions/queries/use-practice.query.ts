// O treino lê o acervo guardado no aparelho: funciona sem conexão.
import { useQuery } from '@tanstack/react-query';

import type { ExamId } from '@contracts/queries/get-study-profile.query';

import { library } from '@/core/content/instance';
import { contentQueryKey, type PracticeFilter } from '@/core/content/library';

export type { PracticeFilter };

// Só muda com uma sincronização, que invalida o prefixo.
const local = { networkMode: 'always', staleTime: Infinity } as const;

/** Temas com ao menos uma questão para treino no vestibular. */
export function useTopicList(exam: ExamId) {
  return useQuery({ queryKey: [...contentQueryKey, 'topics', exam], queryFn: () => library.topics(exam), ...local });
}

/**
 * A lista do treino, só com identificadores. Fica fora do prefixo do acervo: não muda no meio do
 * treino, e uma visita nova lê de novo.
 */
export function usePracticeList({ exam, area, topicId }: PracticeFilter) {
  return useQuery({
    queryKey: ['practice', exam, area ?? null, topicId ?? null],
    queryFn: () => library.practiceQuestions({ exam, area, topicId }),
    ...local,
    gcTime: 0,
  });
}

/** O texto da questão aberta. `null`: foi retirada do acervo. */
export function usePracticeQuestion(questionId: string | null) {
  return useQuery({
    queryKey: [...contentQueryKey, 'question', questionId],
    queryFn: () => (questionId === null ? null : library.practiceQuestion(questionId)),
    enabled: questionId !== null,
    ...local,
  });
}
