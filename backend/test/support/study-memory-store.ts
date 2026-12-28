import type { StudyProfileRecord, StudyScheduleRecord } from '../../src/application/ports/study-plan.port.ts';
import type {
  FocusDailyRow,
  StudyProfileViewRow,
  StudyReadStore,
  StudyScheduleViewRow,
} from '../../src/application/ports/study-read-models.port.ts';
import type { FocusSessionRecord } from '../../src/application/ports/study-records.port.ts';
import type { Tx } from '../../src/application/ports/unit-of-work.port.ts';

// Parte de perfil, cronograma e foco do dublê em memória, com a mesma semântica dos repositórios Drizzle.

export type StudyState = {
  profiles: Map<string, StudyProfileRecord>;
  schedules: Map<string, StudyScheduleRecord>;
  focusSessions: Map<string, FocusSessionRecord & { recordedAt: Date }>;
  profileView: Map<string, StudyProfileViewRow>;
  scheduleView: Map<string, StudyScheduleViewRow>;
  focusDaily: Map<string, FocusDailyRow & { userId: string; day: string }>;
};

export const emptyStudyState = (): StudyState => ({
  profiles: new Map(),
  schedules: new Map(),
  focusSessions: new Map(),
  profileView: new Map(),
  scheduleView: new Map(),
  focusDaily: new Map(),
});

type StudyTx = Pick<Tx, 'studyProfiles' | 'studySchedules' | 'routineProgress' | 'studyReadModels'>;

export function bindStudy(s: StudyState, now: () => Date): StudyTx {
  return {
    studyProfiles: {
      async merge(userId, { scoreGoals, ...changes }, { answeredAt }) {
        const current: StudyProfileRecord = s.profiles.get(userId) ?? {
          userId,
          version: 0,
          targetExam: null,
          examHorizon: null,
          examHorizonSetAt: null,
          dailyStudyMinutes: null,
          hardestArea: null,
          scoreGoals: { enem: null, fuvest: null, unicamp: null },
          pushEnabled: null,
          dailyReminderEnabled: null,
          pomodoro: null,
        };
        const next = {
          ...current,
          ...changes,
          scoreGoals: { ...current.scoreGoals, ...scoreGoals },
          examHorizonSetAt: changes.examHorizon === undefined ? current.examHorizonSetAt : answeredAt,
          version: current.version + 1,
        };
        s.profiles.set(userId, next);
        return next.version;
      },
      async find(userId) {
        return s.profiles.get(userId) ?? null;
      },
    },
    studySchedules: {
      async replace(userId, { weekdays, blocks }) {
        const version = (s.schedules.get(userId)?.version ?? 0) + 1;
        s.schedules.set(userId, { userId, version, weekdays, blocks });
        return version;
      },
      async find(userId) {
        return s.schedules.get(userId) ?? null;
      },
    },
    routineProgress: {
      async insert(session) {
        s.focusSessions.set(session.id, session);
      },
      async find(id) {
        return s.focusSessions.get(id) ?? null;
      },
    },
    studyReadModels: {
      async upsertProfileView(row) {
        if ((s.profileView.get(row.userId)?.aggregateVersion ?? 0) >= row.aggregateVersion) return false;
        s.profileView.set(row.userId, { ...row, asOf: now() });
        return true;
      },
      async upsertScheduleView(row) {
        if ((s.scheduleView.get(row.userId)?.aggregateVersion ?? 0) >= row.aggregateVersion) return false;
        s.scheduleView.set(row.userId, { ...row, asOf: now() });
        return true;
      },
      async addFocusSession({ userId, day, method, focusSeconds, completed }) {
        const key = `${userId}|${day}|${method}`;
        const current = s.focusDaily.get(key);
        s.focusDaily.set(key, {
          userId,
          day,
          method,
          sessions: (current?.sessions ?? 0) + 1,
          completedSessions: (current?.completedSessions ?? 0) + (completed ? 1 : 0),
          focusSeconds: (current?.focusSeconds ?? 0) + focusSeconds,
          longestFocusSeconds: Math.max(current?.longestFocusSeconds ?? 0, focusSeconds),
          asOf: now(),
        });
      },
    },
  };
}

export const studyReadStoreOf = (state: () => StudyState): StudyReadStore => ({
  async profile(userId) {
    return state().profileView.get(userId) ?? null;
  },
  async schedule(userId) {
    return state().scheduleView.get(userId) ?? null;
  },
  async focusDay(userId, day) {
    return [...state().focusDaily.values()].filter((r) => r.userId === userId && r.day === day);
  },
});
