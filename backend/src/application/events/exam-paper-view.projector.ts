import { assetIdsOf } from '../../domain/content/image.ts';
import { questionBlocks } from '../content/question-blocks.ts';
import type { ExamPaperRecord, QuestionRecord } from '../ports/exam-paper.port.ts';
import type { Tx } from '../ports/unit-of-work.port.ts';

/** Provas mais recentes primeiro; dentro da prova, a ordem das questões. O id da prova desempata. */
const sortKey = (paper: ExamPaperRecord, q: QuestionRecord) =>
  [9999 - paper.year, paper.id, String(q.number).padStart(3, '0'), q.foreignLanguage ?? 'xx'].join('-');

/** Mesma estratégia do projetor de redações: estado atual do agregado, aplicado por versão. */
export async function projectExamPaperView(tx: Tx, paperId: string): Promise<boolean> {
  const paper = await tx.examPapers.find(paperId);
  if (!paper) return false;
  const questions = paper.status === 'published' ? await tx.examPapers.publishedQuestions(paperId) : [];
  const { exam, year, stage } = paper;
  return tx.contentReadModels.replaceExamPaperView(
    paper,
    questions.map((q) => ({ ...q, exam, year, stage, sortKey: sortKey(paper, q), requiresConnection: assetIdsOf(questionBlocks(q, null)).length > 0 })),
    assetIdsOf(questions.flatMap((q) => questionBlocks(q, q.explanation))),
  );
}
