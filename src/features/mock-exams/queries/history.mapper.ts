import type { MockExamHistoryView } from '@contracts/queries/get-mock-exam-history.query';

import { paperTitle } from './attempt.mapper';
import type { LocalMockExam } from './use-mock-exams.query';

export type ResultRow = { mockExamId: string; title: string; detail: string };

const dayOf = (at: string | number) => new Date(at).toLocaleDateString('pt-BR');

function localDetail(state: LocalMockExam['state']): string {
  if (state === 'failed') return 'O envio foi recusado';
  return state === 'received' ? 'Corrigindo' : 'Aguardando envio';
}

/** Junta o que o servidor lista com o que acabou de ser concluído neste aparelho, do mais novo ao mais antigo. */
export function resultRows(server: MockExamHistoryView['items'], local: LocalMockExam[]): ResultRow[] {
  const listed = new Set(server.map((item) => item.mockExamId));
  const waiting = local
    .filter((item) => !listed.has(item.mockExamId))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((item) => ({
      mockExamId: item.mockExamId,
      title: `Simulado de ${dayOf(item.createdAt)}`,
      detail: localDetail(item.state),
    }));
  const known = server.map((item) => {
    const day = dayOf(item.createdAt);
    if (item.status === 'completed' && item.result) {
      return {
        mockExamId: item.mockExamId,
        title: paperTitle(item.result.paper),
        detail: `${item.result.correct} de ${item.result.total} acertos · ${day}`,
      };
    }
    return {
      mockExamId: item.mockExamId,
      title: `Simulado de ${day}`,
      detail: item.status === 'failed' ? 'Não foi possível corrigir' : 'Corrigindo',
    };
  });
  return [...waiting, ...known];
}
