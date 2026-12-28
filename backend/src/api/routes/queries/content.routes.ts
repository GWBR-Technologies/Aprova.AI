import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import type { makeGetEssayThemeListHandler } from '../../../application/queries/get-essay-theme-list.handler.ts';
import type { makeGetEssayThemeHandler } from '../../../application/queries/get-essay-theme.handler.ts';
import { parseInput } from '../../errors.ts';

import type { ExamId } from '@contracts/queries/get-study-profile.query.ts';

export type ContentQueryHandlers = {
  getEssayThemeList: ReturnType<typeof makeGetEssayThemeListHandler>;
  getEssayTheme: ReturnType<typeof makeGetEssayThemeHandler>;
};

// O vestibular vai explícito: o do perfil é só o filtro inicial do app.
const examSchema = z.enum(['enem', 'fuvest', 'unicamp', 'outros']) satisfies z.ZodType<ExamId>;
const examQuery = z.object({ exam: examSchema });
const themeParams = z.object({ themeId: z.uuid() });

export function registerContentRoutes(app: FastifyInstance, handlers: ContentQueryHandlers) {
  app.get('/essay-themes', (request) => handlers.getEssayThemeList(parseInput(examQuery, request.query).exam));
  app.get('/essay-themes/:themeId', (request) => handlers.getEssayTheme(parseInput(themeParams, request.params).themeId));
}
