import type { ExamPaper, Question } from '@contracts/queries/get-exam-paper-questions.query';

import type { MockAttempt } from '@/core/storage/mock-attempt';

import {
  blankCount,
  completionPayload,
  formatDuration,
  imageIdsOf,
  languagesOf,
  paperTitle,
  questionsFor,
} from './attempt.mapper';

const paper: ExamPaper = {
  paperId: 'paper-1',
  exam: 'enem',
  year: 2030,
  application: 'regular',
  stage: '1º dia',
  durationMinutes: 330,
  questionCount: 2,
  version: 1,
};

const question = (questionId: string, number: number, foreignLanguage: Question['foreignLanguage'] = null): Question => ({
  questionId,
  paperId: 'paper-1',
  number,
  foreignLanguage,
  area: 'linguagens',
  subject: null,
  topicId: null,
  statement: [{ kind: 'text', text: 'Qual cor o exemplo inventado usa?' }],
  options: [
    { id: 'A', content: [{ kind: 'image', assetId: 'aa', description: 'Um quadrado azul' }] },
    { id: 'B', content: [{ kind: 'image', assetId: 'aa', description: 'Um quadrado azul' }] },
  ],
  sourceUrl: 'https://example.com/prova',
  credit: 'Questão inventada',
});

const questions = [question('q2', 2), question('q1-en', 1, 'en'), question('q1-es', 1, 'es')];

describe('mapeamento do simulado', () => {
  it('pergunta só as línguas que a prova tem e mostra a escolhida na ordem da prova', () => {
    expect(languagesOf(questions)).toEqual(['en', 'es']);
    expect(languagesOf([question('q2', 2)])).toEqual([]);
    expect(questionsFor(questions, 'es').map((q) => q.questionId)).toEqual(['q1-es', 'q2']);
  });

  it('não repete a imagem usada em duas alternativas', () => {
    expect(imageIdsOf(questions)).toEqual(['aa']);
  });

  it('envia todas as questões, com a em branco como null', () => {
    const attempt: MockAttempt = {
      mockExamId: 'mock-1',
      paper,
      questions: questionsFor(questions, 'en'),
      foreignLanguage: 'en',
      startedAt: '2030-11-03T16:00:00.000Z',
      answers: { q2: 'B' },
      index: 0,
    };

    expect(blankCount(attempt)).toBe(1);
    expect(completionPayload(attempt, new Date('2030-11-03T18:00:00.000Z'))).toEqual({
      mockExamId: 'mock-1',
      paperId: 'paper-1',
      foreignLanguage: 'en',
      startedAt: '2030-11-03T16:00:00.000Z',
      finishedAt: '2030-11-03T18:00:00.000Z',
      answers: [
        { questionId: 'q1-en', selectedOption: null },
        { questionId: 'q2', selectedOption: 'B' },
      ],
    });
  });

  it('não envia um fim anterior ao começo quando o relógio do aparelho volta', () => {
    const attempt: MockAttempt = {
      mockExamId: 'mock-1',
      paper,
      questions: [],
      foreignLanguage: null,
      startedAt: '2030-11-03T16:00:00.000Z',
      answers: {},
      index: 0,
    };

    expect(completionPayload(attempt, new Date('2030-11-03T15:00:00.000Z')).finishedAt).toBe('2030-11-03T16:00:00.000Z');
  });

  it('escreve o nome e a duração da prova', () => {
    expect(paperTitle(paper)).toBe('Enem 2030 · 1º dia');
    expect(paperTitle({ ...paper, application: 'reaplicação' })).toBe('Enem 2030 · 1º dia · reaplicação');
    expect([formatDuration(330 * 60), formatDuration(5 * 3600), formatDuration(2_700)]).toEqual(['5h30', '5h', '45min']);
  });
});
