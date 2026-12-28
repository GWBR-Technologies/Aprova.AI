import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeGetEssayThemeListHandler } from '../../../application/queries/get-essay-theme-list.handler.ts';
import type { makeGetEssayThemeHandler } from '../../../application/queries/get-essay-theme.handler.ts';
import type { makeGetExamPaperListHandler } from '../../../application/queries/get-exam-paper-list.handler.ts';
import type { makeGetExamPaperQuestionsHandler } from '../../../application/queries/get-exam-paper-questions.handler.ts';
import type { makeGetPracticeQuestionsHandler } from '../../../application/queries/get-practice-questions.handler.ts';
import type { makeGetTopicListHandler } from '../../../application/queries/get-topic-list.handler.ts';
import { parseInput } from '../../errors.ts';

import type { PracticeQuestionsRequest } from '@contracts/queries/get-practice-questions.query.ts';
import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query.ts';

export type ContentQueryHandlers = {
  getEssayThemeList: ReturnType<typeof makeGetEssayThemeListHandler>;
  getEssayTheme: ReturnType<typeof makeGetEssayThemeHandler>;
  getExamPaperList: ReturnType<typeof makeGetExamPaperListHandler>;
  getExamPaperQuestions: ReturnType<typeof makeGetExamPaperQuestionsHandler>;
  getPracticeQuestions: ReturnType<typeof makeGetPracticeQuestionsHandler>;
  getTopicList: ReturnType<typeof makeGetTopicListHandler>;
};

// O vestibular vai explícito: o do perfil é só o filtro inicial do app.
const examSchema = z.enum(['enem', 'fuvest', 'unicamp', 'outros']) satisfies z.ZodType<ExamId>;
const examQuery = z.object({ exam: examSchema });
const themeParams = z.object({ themeId: z.uuid() });
const paperParams = z.object({ paperId: z.uuid() });
const topicsQuery = examQuery.extend({ subject: z.string().trim().min(1).max(100).optional() });
const practiceQuery = examQuery.extend({
  area: (z.enum(['linguagens', 'matematica', 'natureza', 'humanas']) satisfies z.ZodType<StudyArea>).optional(),
  topicId: z.uuid().optional(),
  after: z.string().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
}) satisfies z.ZodType<PracticeQuestionsRequest>;

export function registerContentRoutes(app: FastifyInstance, handlers: ContentQueryHandlers) {
  app.get('/essay-themes', (request) => handlers.getEssayThemeList(parseInput(examQuery, request.query).exam));
  app.get('/essay-themes/:themeId', (request) => handlers.getEssayTheme(parseInput(themeParams, request.params).themeId));
  app.get('/exam-papers', (request) => handlers.getExamPaperList(parseInput(examQuery, request.query).exam));
  app.get('/exam-papers/:paperId/questions', (request) => handlers.getExamPaperQuestions(parseInput(paperParams, request.params).paperId));
  app.get('/questions', (request) => handlers.getPracticeQuestions(parseInput(practiceQuery, request.query)));
  app.get('/topics', (request) => handlers.getTopicList(parseInput(topicsQuery, request.query)));
}
