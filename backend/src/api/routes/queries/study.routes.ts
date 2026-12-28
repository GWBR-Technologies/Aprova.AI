import type { FastifyInstance } from 'fastify';

import type { makeGetFocusSummaryHandler } from '../../../application/queries/get-focus-summary.handler.ts';
import type { makeGetStudyProfileHandler } from '../../../application/queries/get-study-profile.handler.ts';
import type { makeGetStudyScheduleHandler } from '../../../application/queries/get-study-schedule.handler.ts';
import type { makeGetStudyStreakHandler } from '../../../application/queries/get-study-streak.handler.ts';

export type StudyQueryHandlers = {
  getStudyProfile: ReturnType<typeof makeGetStudyProfileHandler>;
  getStudySchedule: ReturnType<typeof makeGetStudyScheduleHandler>;
  getFocusSummary: ReturnType<typeof makeGetFocusSummaryHandler>;
  getStudyStreak: ReturnType<typeof makeGetStudyStreakHandler>;
};

export function registerStudyRoutes(app: FastifyInstance, handlers: StudyQueryHandlers) {
  app.get('/me/study-profile', (request) => handlers.getStudyProfile(request.userId));
  app.get('/me/study-schedule', (request) => handlers.getStudySchedule(request.userId));
  app.get('/me/focus-summary', (request) => handlers.getFocusSummary(request.userId));
  app.get('/me/study-streak', (request) => handlers.getStudyStreak(request.userId));
}
