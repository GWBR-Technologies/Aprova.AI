import type { MockExamHistoryView } from '@contracts/queries/get-mock-exam-history.query';

import { resultRows } from './history.mapper';

const server: MockExamHistoryView['items'] = [
  { mockExamId: 'mock-2', status: 'processing', result: null, createdAt: '2030-11-02T12:00:00Z' },
  { mockExamId: 'mock-1', status: 'failed', result: null, createdAt: '2030-11-01T12:00:00Z' },
];

describe('lista de resultados', () => {
  it('mostra primeiro o que ainda só está no aparelho, sem repetir o que o servidor já lista', () => {
    const rows = resultRows(server, [
      { mockExamId: 'mock-2', createdAt: Date.UTC(2030, 10, 2, 12), state: 'received' },
      { mockExamId: 'mock-3', createdAt: Date.UTC(2030, 10, 3, 12), state: 'queued-locally' },
      { mockExamId: 'mock-4', createdAt: Date.UTC(2030, 10, 4, 12), state: 'failed' },
    ]);

    expect(rows.map((row) => [row.mockExamId, row.detail])).toEqual([
      ['mock-4', 'O envio foi recusado'],
      ['mock-3', 'Aguardando envio'],
      ['mock-2', 'Corrigindo'],
      ['mock-1', 'Não foi possível corrigir'],
    ]);
  });
});
