import { randomUUID } from 'node:crypto';

import Fastify, { type FastifyInstance } from 'fastify';
import { beforeEach, describe, expect, it } from 'vitest';

import { registerErrorHandler } from '../../src/api/errors.ts';
import { registerContentRoutes } from '../../src/api/routes/queries/content.routes.ts';
import { makeGetEssayThemeListHandler } from '../../src/application/queries/get-essay-theme-list.handler.ts';
import { makeGetEssayThemeHandler } from '../../src/application/queries/get-essay-theme.handler.ts';
import { exampleTheme } from '../support/content-memory-store.ts';
import { memoryStore } from '../support/memory-store.ts';

import type { EssayThemeListView } from '@contracts/queries/get-essay-theme-list.query.ts';

const now = new Date('2026-12-27T12:00:00Z');
const asOf = new Date('2026-12-01T12:00:00Z');
let store: ReturnType<typeof memoryStore>;
let app: FastifyInstance;

beforeEach(() => {
  store = memoryStore();
  app = Fastify();
  app.decorateRequest('correlationId', '');
  registerErrorHandler(app);
  registerContentRoutes(app, {
    getEssayThemeList: makeGetEssayThemeListHandler({ reads: store.contentReads, now: () => now }),
    getEssayTheme: makeGetEssayThemeHandler({ reads: store.contentReads }),
  });
});

describe('temas de redação', () => {
  const add = (over: Partial<Parameters<typeof exampleTheme>[0]> = {}) => {
    const theme = exampleTheme({ id: randomUUID(), ...over });
    store.state.content.essayThemeView.set(theme.id, { ...theme, asOf });
    return theme;
  };

  it('lista só os publicados do vestibular pedido, do mais recente para o mais antigo', async () => {
    const [old, recent, second] = [add({ year: 2019 }), add({ year: 2021 }), add({ year: 2021, position: 2 })];
    add({ exam: 'fuvest' });
    add({ status: 'withdrawn' });

    const body = (await app.inject({ url: '/essay-themes?exam=enem' })).json<EssayThemeListView>();
    expect(body.items.map((t) => t.themeId)).toEqual([recent.id, second.id, old.id]);
    expect(body.items[0]).toEqual({
      themeId: recent.id,
      exam: 'enem',
      year: 2021,
      application: 'regular',
      position: 1,
      title: recent.title,
      genre: recent.genre,
    });
    expect(body.asOf).toBe(asOf.toISOString());
  });

  it('sem temas, responde lista vazia com o instante da leitura', async () => {
    expect((await app.inject({ url: '/essay-themes?exam=unicamp' })).json()).toEqual({ items: [], asOf: now.toISOString() });
  });

  it('devolve o tema com o aviso de textos de apoio omitidos', async () => {
    const theme = add({ supportTextsOmitted: true });
    expect((await app.inject({ url: `/essay-themes/${theme.id}` })).json()).toEqual({
      themeId: theme.id,
      exam: 'enem',
      year: 2020,
      application: 'regular',
      position: 1,
      title: theme.title,
      genre: theme.genre,
      instructions: theme.instructions,
      supportTexts: [],
      supportTextsOmitted: true,
      sourceUrl: theme.sourceUrl,
      credit: theme.credit,
      version: 1,
      asOf: asOf.toISOString(),
    });
  });

  it('tema retirado ou inexistente responde 404; vestibular ou id inválido, 400', async () => {
    const withdrawn = add({ status: 'withdrawn' });
    const status = async (url: string) => (await app.inject({ url })).statusCode;
    expect(await status(`/essay-themes/${withdrawn.id}`)).toBe(404);
    expect(await status(`/essay-themes/${randomUUID()}`)).toBe(404);
    expect(await status('/essay-themes/abc')).toBe(400);
    expect(await status('/essay-themes?exam=outro')).toBe(400);
    expect(await status('/essay-themes')).toBe(400);
  });
});
