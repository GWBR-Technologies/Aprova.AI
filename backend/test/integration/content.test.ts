import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { and, asc, eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pino from 'pino';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { makeAnswerQuestionHandler } from '../../src/application/commands/answer-question.handler.ts';
import { makeCompleteMockExamHandler } from '../../src/application/commands/complete-mock-exam.handler.ts';
import { makeImportContentHandler } from '../../src/application/content/import-content.handler.ts';
import { makePublishContentHandler } from '../../src/application/content/publish-content.handler.ts';
import { makeReviewContentHandler } from '../../src/application/content/review-content.handler.ts';
import { makeWithdrawContentHandler } from '../../src/application/content/withdraw-content.handler.ts';
import { InvalidCommand } from '../../src/application/errors.ts';
import { projectEssayThemeView } from '../../src/application/events/essay-theme-view.projector.ts';
import { projectExamPaperView } from '../../src/application/events/exam-paper-view.projector.ts';
import type { LoadedContent } from '../../src/application/ports/content-admin.port.ts';
import { ContentImagesUnavailable } from '../../src/application/ports/content-image.port.ts';
import type { OutboxMessage } from '../../src/application/messages.ts';
import { makeGetContentChangesHandler } from '../../src/application/queries/get-content-changes.handler.ts';
import { readContentFolder } from '../../src/infrastructure/content/content-folder.ts';
import { contentAdminUnitOfWork } from '../../src/infrastructure/persistence/content-admin.repository.ts';
import { contentChangesStore } from '../../src/infrastructure/persistence/content-changes.repository.ts';
import { contentReadStore } from '../../src/infrastructure/persistence/content-read-models.repository.ts';
import { createDatabase, type Database } from '../../src/infrastructure/persistence/database.ts';
import { answerKeys, essayThemes, examPapers, examPaperView, practiceAnswers, questionView, topics } from '../../src/infrastructure/persistence/schema-content.ts';
import { mockExams, outbox, users } from '../../src/infrastructure/persistence/schema.ts';
import { drizzleUnitOfWork } from '../../src/infrastructure/persistence/unit-of-work.ts';
import { makeMockExamProcessor } from '../../src/workers/mock-exam-processing/mock-exam-processing.worker.ts';
import { makeProjectionsProcessor } from '../../src/workers/projections/projections.worker.ts';
import { contentFolder, paperFile, PNG, questionFile, themeFile } from '../support/content-folder.ts';
import { assetIdOf, memoryContentImages } from '../support/content-images.ts';
import { exampleTheme } from '../support/content-memory-store.ts';
import { answerTo, mockExamOf } from '../support/exam-commands.ts';

import type { ContentPack } from '@contracts/content/content-pack.ts';
import type { ContentChangesView } from '@contracts/queries/get-content-changes.query.ts';

// Acervo com Postgres real. Usa TEST_DATABASE_URL e recria os esquemas: use só um banco descartável.
// Todo o conteúdo é inventado e marcado como EXEMPLO; nenhuma prova real entra nos testes.
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('integração do acervo', () => {
  let db: Database;
  let apiDb: Database;

  beforeAll(async () => {
    db = createDatabase(url ?? '', 5);
    await db.execute(sql`DROP SCHEMA IF EXISTS "write" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "read" CASCADE`);
    await db.execute(sql`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../migrations', import.meta.url)) });
    const restricted = new URL(url ?? '');
    restricted.searchParams.set('options', '-c role=aprova_api');
    apiDb = createDatabase(restricted.toString(), 2);
  });

  afterAll(async () => {
    await Promise.all([db?.$client.end(), apiDb?.$client.end()]);
  });

  it('o catálogo e a projeção acompanham a publicação e a retirada de um tema', async () => {
    const uow = drizzleUnitOfWork(db);
    const reads = contentReadStore(db);
    const { version: contentVersion, aggregateVersion: version, ...fields } = exampleTheme({ id: crypto.randomUUID() });
    await db.insert(essayThemes).values({ ...fields, contentVersion, version, updatedAt: new Date() });
    const expected = exampleTheme({ id: fields.id });

    expect(await uow.run((tx) => projectEssayThemeView(tx, fields.id))).toBe(true);
    expect(await uow.run((tx) => projectEssayThemeView(tx, fields.id))).toBe(false);
    expect(await uow.run((tx) => tx.essayThemes.findPublished(fields.id))).toMatchObject(expected);
    expect(await reads.essayTheme(fields.id)).toMatchObject(expected);
    expect(await reads.essayThemes('enem')).toHaveLength(1);

    await db.update(essayThemes).set({ status: 'withdrawn', version: 2 }).where(eq(essayThemes.id, fields.id));
    expect(await uow.run((tx) => projectEssayThemeView(tx, fields.id))).toBe(true);
    // Um evento de publicação atrasado, com a versão antiga, não traz o tema de volta.
    expect(await uow.run((tx) => tx.contentReadModels.upsertEssayThemeView(expected, []))).toBe(false);
    expect(await reads.essayTheme(fields.id)).toBeNull();
    expect(await reads.essayThemes('enem')).toEqual([]);
    expect(await uow.run((tx) => tx.essayThemes.findPublished(fields.id))).toBeNull();
    expect(await uow.run((tx) => tx.essayThemes.find(fields.id))).toMatchObject({ status: 'withdrawn' });
  });

  describe('carga por operador', () => {
    const logger = pino({ level: 'silent' });
    const now = () => new Date();
    const sourceUrl = 'https://exemplo.invalid/gabarito';
    const key = (correctOption: string | null) => ({ answerKey: { correctOption, officialStatus: 'final', sourceUrl } });
    const slug = 'prova-enem-2020-regular-1o-dia';
    const admin = () => ({ uow: contentAdminUnitOfWork(db), now, newId: randomUUID });
    const importFolder = async (content: unknown, files?: Record<string, Buffer>) => {
      const loaded = await readContentFolder(await contentFolder(content, files));
      return { loaded, outcome: await makeImportContentHandler(admin())(loaded, 'Ana') };
    };
    const publish = (loaded: LoadedContent) => makePublishContentHandler({ ...admin(), images: storage.images })(loaded);
    let storage = memoryContentImages();

    async function release(content: unknown, files?: Record<string, Buffer>) {
      const { loaded } = await importFolder(content, files);
      await makeReviewContentHandler(admin())(loaded, 'Bia');
      return publish(loaded);
    }

    const database = new URL(url ?? 'postgres://localhost/').pathname.slice(1);
    const script = fileURLToPath(new URL('../../src/bootstrap/content.ts', import.meta.url));
    const run = (...args: string[]) =>
      new Promise<{ code: number; output: string }>((resolve) => {
        execFile(process.execPath, [script, ...args], { env: { DATABASE_URL: url } }, (error, stdout, stderr) => {
          resolve({ code: error ? Number(error.code) : 0, output: stdout + stderr });
        });
      });

    /** Entrega aos Workers o que estiver pendente no outbox, até não sobrar nada. */
    async function work() {
      const uow = drizzleUnitOfWork(db);
      const project = makeProjectionsProcessor({ uow, logger });
      const grade = makeMockExamProcessor({ uow, logger, now, newId: randomUUID });
      const seen: OutboxMessage['type'][] = [];
      for (;;) {
        const pending = await uow.run((tx) => tx.outbox.claimPending(100));
        if (pending.length === 0) return seen;
        for (const { id, message } of pending) {
          const delivery = { jobId: 'j', message, attemptsMade: 0, maxAttempts: 5 };
          if (message.type === 'MockExamCompleted' || message.type === 'MockExamRegradeRequested') await grade(delivery);
          await project(delivery);
          seen.push(message.type);
          await uow.run((tx) => tx.outbox.markPublished([id], now()));
        }
      }
    }

    beforeEach(async () => {
      storage = memoryContentImages();
      await db.execute(sql`TRUNCATE write.content_drafts, write.exam_papers, write.essay_themes, write.topics, write.mock_exams, write.outbox,
        read.exam_paper_view, read.question_view, read.question_removal_view, read.content_revision, read.essay_theme_view, read.content_asset_view CASCADE`);
    });

    it('repetir a carga não grava nada, e o rascunho não aparece para o aluno', async () => {
      const content = paperFile([questionFile(1)]);
      expect((await importFolder(content)).outcome).toBe('saved');
      expect((await importFolder(content)).outcome).toBe('unchanged');
      expect(await db.select().from(outbox)).toEqual([]);
      expect(await contentReadStore(db).examPapers('enem')).toEqual([]);
    });

    it('só publica depois da revisão de outra pessoa, sobre o mesmo conteúdo', async () => {
      const { loaded } = await importFolder(paperFile([questionFile(1)]));
      const review = makeReviewContentHandler(admin());
      await expect(publish(loaded)).rejects.toThrow('falta a revisão');
      await expect(review(loaded, 'ana')).rejects.toThrow('outra pessoa');

      await importFolder(paperFile([questionFile(1, key('C'))]));
      await expect(review(loaded, 'Bia')).rejects.toThrow('diferente do rascunho');

      // Uma carga nova apaga a revisão da anterior.
      const { loaded: latest } = await importFolder(paperFile([questionFile(1)]));
      await review(latest, 'Bia');
      const { loaded: unreviewed } = await importFolder(paperFile([questionFile(1, key('C'))]));
      await expect(publish(unreviewed)).rejects.toThrow('falta a revisão');

      // A pasta publicada também precisa ser a que foi revisada.
      await review(unreviewed, 'Bia');
      await expect(publish(latest)).rejects.toThrow('diferente do rascunho');
    });

    it('publica o que está liberado e diz o que ficou de fora e por quê', async () => {
      const report = await release(
        paperFile([
          questionFile(1),
          questionFile(2, { licenseStatus: 'pending' }),
          questionFile(3, { answerKey: null }),
        ]),
      );
      expect(report).toMatchObject({ published: 1, complete: false, recalculating: 0 });
      expect(report.held).toEqual([
        { item: 'questão 2', reasons: ['licença não liberada'] },
        { item: 'questão 3', reasons: ['sem gabarito'] },
      ]);

      await work();
      const reads = contentReadStore(db);
      const filter = { exam: 'enem' as const, area: null, topicId: null, after: null, limit: 10 };
      expect(await reads.examPapers('enem')).toEqual([]);
      const [question, ...others] = await reads.practiceQuestions(filter);
      expect(question).toMatchObject({ number: 1, correctOption: 'B', answerKeyVersion: 1, explanation: null, topicId: null });
      expect(others).toEqual([]);
      expect(await reads.practiceQuestions({ ...filter, after: question?.sortKey ?? null })).toEqual([]);
    });

    describe('imagens', () => {
      const figure = (file: string) => [{ kind: 'image', file, description: 'EXEMPLO: figura' }];
      const [first, second, third] = [1, 2, 3].map((n) => Buffer.concat([PNG, Buffer.from([n])]));
      const files = { 'a.png': first!, 'b.png': second!, 'c.png': third! };
      const content = paperFile([
        questionFile(1, { statement: figure('a.png') }),
        questionFile(2, { statement: figure('a.png'), explanation: { author: 'EXEMPLO', reviewer: 'EXEMPLO', content: figure('b.png') } }),
        questionFile(3, { statement: figure('c.png'), licenseStatus: 'pending' }),
      ]);
      const published = async (bytes: Uint8Array) => contentReadStore(db).isAssetPublished(assetIdOf(bytes));

      it('envia só as dos itens liberados, uma vez cada, e as serve até a retirada', async () => {
        const report = await release(content, files);
        expect(report).toMatchObject({ published: 2, held: [{ item: 'questão 3', reasons: ['licença não liberada'] }] });
        expect(storage.writes).toEqual([first, second].map((bytes) => assetIdOf(bytes!)));
        expect(await published(first!)).toBe(false);

        await work();
        expect(await Promise.all([first, second, third].map((bytes) => published(bytes!)))).toEqual([true, true, false]);

        await makeWithdrawContentHandler(admin())(slug);
        await work();
        expect(await published(first!)).toBe(false);
      });

      it('uma falha no envio cancela a publicação, e a nova tentativa conclui', async () => {
        const { loaded } = await importFolder(content, files);
        await makeReviewContentHandler(admin())(loaded, 'Bia');
        storage.setDown(true);
        await expect(publish(loaded)).rejects.toBeInstanceOf(ContentImagesUnavailable);
        expect(await db.select().from(outbox)).toEqual([]);

        storage.setDown(false);
        expect(await publish(loaded)).toMatchObject({ published: 2 });
      });

      it('sem revisão, nenhuma imagem sai da pasta', async () => {
        const { loaded } = await importFolder(content, files);
        await expect(publish(loaded)).rejects.toThrow('falta a revisão');
        expect(storage.writes).toEqual([]);
      });
    });

    it('nada liberado: a publicação é recusada e o aluno não vê nada', async () => {
      await expect(release(paperFile([questionFile(1, { licenseStatus: 'denied' })]))).rejects.toThrow('nada a publicar: licença não liberada');
      expect(await db.select().from(outbox)).toEqual([]);
    });

    it('alterar o que já foi publicado exige versão nova e o mesmo caderno', async () => {
      const content = paperFile([questionFile(1)]);
      await release(content);
      await expect(publish(await readContentFolder(await contentFolder(content)))).rejects.toThrow('já foi publicada');
      await expect(importFolder(paperFile([questionFile(1, key('A'))]))).rejects.toThrow('pelo menos 2');
      await expect(release(paperFile([questionFile(1)], { contentVersion: 2, booklet: 'OUTRO' }))).rejects.toThrow('mesmo caderno');
    });

    it('aceita só tema de estudo da lista', async () => {
      const content = paperFile([questionFile(1, { subject: 'Matéria', topic: 'Tema' })]);
      await expect(importFolder(content)).rejects.toThrow('Matéria / Tema');
      await db.insert(topics).values({ subject: 'Matéria', name: 'Tema' });
      await release(content);
      await work();
      expect(await contentReadStore(db).topics('enem', null)).toMatchObject([{ subject: 'Matéria', name: 'Tema' }]);
      expect(await contentReadStore(db).topics('enem', 'Outra')).toEqual([]);
    });

    it('gabarito corrigido cria versão nova, refaz os simulados e preserva a resposta do treino', async () => {
      const uow = drizzleUnitOfWork(db);
      const userId = randomUUID();
      await db.insert(users).values({ id: userId, provider: 'google', providerSub: userId });
      const languages = { questionCount: 2, foreignLanguages: ['en', 'es'] };
      const first = [questionFile(1, { foreignLanguage: 'en' }), questionFile(1, { foreignLanguage: 'es' }), questionFile(2)];
      const { id: paperId, complete } = await release(paperFile(first, languages));
      expect(complete).toBe(true);
      await work();

      const questions = await contentReadStore(db).paperQuestions(paperId);
      expect(questions.map((q) => [q.number, q.foreignLanguage])).toEqual([[1, 'en'], [1, 'es'], [2, null]]);
      const [, spanish, common] = questions.map((q) => q.id);
      if (!spanish || !common) throw new Error('questões ausentes');

      const command = <P>(payload: P) => ({ commandId: randomUUID(), issuedAt: now().toISOString(), payload });
      await makeAnswerQuestionHandler({ uow, now, newId: randomUUID })(userId, command(answerTo(common, { selectedOption: 'B' })));
      const exam = mockExamOf(paperId, { foreignLanguage: 'es', answers: [spanish, common].map((questionId) => ({ questionId, selectedOption: 'B' })) });
      await makeCompleteMockExamHandler({ uow, now, newId: randomUUID })(userId, command(exam));
      expect(await work()).toEqual(['QuestionAnswered', 'MockExamCompleted', 'MockExamProcessed']);
      const result = async () => (await db.select().from(mockExams).where(eq(mockExams.id, exam.mockExamId)))[0]?.result;
      expect(await result()).toMatchObject({ correct: 2, total: 2, recalculated: false });

      const report = await release(paperFile([...first.slice(0, 2), questionFile(2, key('C'))], { ...languages, contentVersion: 2 }));
      expect(report.recalculating).toBe(1);
      expect(await work()).toEqual(['ExamPaperPublished', 'MockExamRegradeRequested', 'MockExamProcessed']);
      expect(await result()).toMatchObject({ correct: 1, recalculated: true, paper: { version: 2 }, wrong: [{ questionId: common, answerKeyVersion: 2 }] });

      const keys = await db.select().from(answerKeys).where(eq(answerKeys.questionId, common)).orderBy(asc(answerKeys.version));
      expect(keys.map((k) => [k.version, k.correctOption])).toEqual([[1, 'B'], [2, 'C']]);
      const answers = await db.select().from(practiceAnswers).where(and(eq(practiceAnswers.userId, userId), eq(practiceAnswers.questionId, common)));
      expect(answers).toMatchObject([{ selectedOption: 'B', answerKeyVersion: 1 }]);
    });

    it('questão que sai da prova deixa as consultas, e a retirada tira a prova inteira', async () => {
      await release(paperFile([questionFile(1), questionFile(2)]));
      const { id, complete } = await release(paperFile([questionFile(1), questionFile(2, { licenseStatus: 'denied' })], { contentVersion: 2 }));
      expect(complete).toBe(false);
      await work();
      expect((await contentReadStore(db).paperQuestions(id)).map((q) => q.number)).toEqual([1]);

      const withdraw = makeWithdrawContentHandler(admin());
      expect(await withdraw(slug)).toBe('withdrawn');
      expect(await withdraw(slug)).toBe('unchanged');
      await work();
      expect(await contentReadStore(db).paperQuestions(id)).toEqual([]);
      await expect(withdraw('prova-que-nao-existe')).rejects.toBeInstanceOf(InvalidCommand);
    });

    describe('diferenças e pacote para o app', () => {
      const changes = (since: number, page: { after?: string; limit?: number } = {}) => makeGetContentChangesHandler({ reads: contentChangesStore(apiDb) })({ since, ...page });
      const numbers = (view: { questions: { number: number }[] }) => view.questions.map((q) => q.number).sort();
      /** Publica a prova com estas questões e devolve a revisão nova. */
      const publishVersion = async (contentVersion: number, questionList: unknown[]) => {
        await release(paperFile(questionList, { contentVersion, questionCount: 3 }));
        await work();
        return (await changes(0)).revision;
      };

      it('cada revisão traz só o que mudou, e as retiradas chegam a quem tinha a questão', async () => {
        expect(await changes(0)).toMatchObject({ revision: 0, reset: false, papers: [], questions: [] });

        const first = await publishVersion(1, [questionFile(1), questionFile(2), questionFile(3, { licenseStatus: 'pending' })]);
        const start = await changes(0);
        expect(numbers(start)).toEqual([1, 2]);
        expect(start.papers).toMatchObject([{ version: 1, mockExam: false, requiresConnection: false }]);
        const paperId = start.papers[0]?.paperId;
        const idOf = Object.fromEntries(start.questions.map((q) => [q.number, q.questionId]));
        expect(await changes(first)).toMatchObject({ papers: [], questions: [], removedQuestionIds: [] });

        const second = await publishVersion(2, [questionFile(1), questionFile(2, key('C')), questionFile(3)]);
        const corrected = await changes(first);
        expect(numbers(corrected)).toEqual([2, 3]);
        expect(corrected.questions.find((q) => q.number === 2)).toMatchObject({ questionId: idOf[2], correctOption: 'C', answerKeyVersion: 2 });
        expect(corrected.papers).toMatchObject([{ paperId, version: 2, mockExam: true }]);

        const third = await publishVersion(3, [questionFile(1), questionFile(2, { licenseStatus: 'denied' }), questionFile(3)]);
        expect(await changes(second)).toMatchObject({ questions: [], removedQuestionIds: [idOf[2]], papers: [{ mockExam: false }] });

        await makeWithdrawContentHandler(admin())(slug);
        await work();
        expect(await changes(third)).toMatchObject({ papers: [], questions: [], removedPaperIds: [paperId], removedQuestionIds: [] });
        expect(await changes(0)).toMatchObject({ papers: [], questions: [], removedPaperIds: [] });

        // Quem ficou sem conexão durante a retirada e a volta ainda apaga o que não voltou.
        const last = await publishVersion(4, [questionFile(1)]);
        const late = await changes(second);
        expect(numbers(late)).toEqual([1]);
        expect(late.removedPaperIds).toEqual([]);
        expect(late.removedQuestionIds).toHaveLength(2);
        expect([first, second, third, last]).toEqual([...new Set([first, second, third, last])].sort((a, b) => a - b));
        expect(await changes(last + 1)).toMatchObject({ reset: true, revision: last, papers: [{ paperId }], removedQuestionIds: [] });
      });

      it('as páginas somadas dão o mesmo que uma só', async () => {
        await publishVersion(1, [questionFile(1), questionFile(2), questionFile(3)]);
        const ids = (view: ContentChangesView) => [...view.papers.map((p) => p.paperId), ...view.questions.map((q) => q.questionId)];
        const seen: string[] = [];
        let after: string | undefined;
        do {
          const page = await changes(0, { limit: 1, after });
          seen.push(...ids(page));
          after = page.nextAfter ?? undefined;
        } while (after);
        expect(seen).toEqual(ids(await changes(0)));
        expect(seen).toHaveLength(4);
      });

      it('provas projetadas ao mesmo tempo ficam em revisões diferentes', async () => {
        const years = [2017, 2018, 2019, 2020];
        for (const year of years) await release(paperFile([questionFile(1)], { year }));
        const papers = await db.select({ id: examPapers.id }).from(examPapers);
        const uow = drizzleUnitOfWork(db);
        await Promise.all(papers.map(({ id }) => uow.run((tx) => projectExamPaperView(tx, id))));
        const rows = await db.select({ paper: examPaperView.revision, question: questionView.revision }).from(examPaperView).innerJoin(questionView, eq(questionView.paperId, examPaperView.id));
        expect(new Set(rows.map((r) => r.paper)).size).toBe(years.length);
        for (const row of rows) expect(row.question).toBe(row.paper);
        expect((await changes(0)).revision).toBe(Math.max(...rows.map((r) => r.paper)));
      });

      it('os comandos cadastram os temas e gravam o pacote só com o que está liberado', async () => {
        const folder = await mkdtemp(join(tmpdir(), 'pacote-'));
        try {
          const [topicsFile, packFile] = [join(folder, 'temas.json'), join(folder, 'pacote.json')];
          await writeFile(topicsFile, JSON.stringify([{ subject: 'EXEMPLO', name: 'Tema 1' }, { subject: 'EXEMPLO', name: 'Tema 2' }]));
          expect(await run('topics', topicsFile, '--database', database)).toEqual({ code: 0, output: 'Temas novos: 2. Já existiam: 0.\n' });
          expect(await run('topics', topicsFile, '--database', database)).toMatchObject({ output: 'Temas novos: 0. Já existiam: 2.\n' });
          await writeFile(topicsFile, '[{ "subject": "EXEMPLO" }]');
          expect(await run('topics', topicsFile, '--database', database)).toMatchObject({ code: 1, output: expect.stringContaining('precisa ser uma lista') });

          expect(await run('pack', packFile, '--database', database)).toMatchObject({ code: 0 });
          expect(JSON.parse(await readFile(packFile, 'utf8'))).toMatchObject({ schemaVersion: 1, revision: 0, papers: [], questions: [], topics: [] });

          const image = [{ kind: 'image', file: 'a.png', description: 'EXEMPLO: figura' }];
          const held = questionFile(3, { licenseStatus: 'pending', statement: [{ kind: 'text', text: 'EXEMPLO: não liberado' }] });
          await release(paperFile([questionFile(1, { subject: 'EXEMPLO', topic: 'Tema 1' }), questionFile(2, { statement: image }), held]), { 'a.png': PNG });
          await work();
          expect(await run('pack', packFile, '--database', database)).toMatchObject({ code: 0, output: expect.stringContaining('Questões: 2, das quais 1 precisam de internet. Temas: 1.') });
          const text = await readFile(packFile, 'utf8');
          const pack = JSON.parse(text) as ContentPack;
          expect(pack).toMatchObject({ revision: (await changes(0)).revision, papers: [{ requiresConnection: true, mockExam: false }], topics: [{ subject: 'EXEMPLO', name: 'Tema 1' }] });
          expect(pack.questions.map((q) => [q.number, q.requiresConnection]).sort()).toEqual([[1, false], [2, true]]);
          expect(text).not.toContain('não liberado');
        } finally {
          await rm(folder, { recursive: true });
        }
      }, 30_000);
    });

    it('tema sai sem os textos de apoio não liberados, com o aviso', async () => {
      const content = [{ kind: 'text', text: 'EXEMPLO: apoio' }];
      const supportTexts = [
        { licenseStatus: 'cleared', content },
        { licenseStatus: 'pending', content: [{ kind: 'text', text: 'EXEMPLO: não liberado' }] },
      ];
      const report = await release(themeFile({ supportTexts }));
      expect(report.held).toEqual([{ item: 'texto de apoio 2', reasons: ['licença não liberada'] }]);
      await work();
      expect(await contentReadStore(db).essayTheme(report.id)).toMatchObject({ supportTexts: content, supportTextsOmitted: true });
      await expect(release(themeFile({ position: 2, licenseStatus: 'pending' }))).rejects.toThrow('nada a publicar');
    });

    it('a linha de comando exige o nome do banco conectado', async () => {
      const dir = await contentFolder(paperFile([questionFile(1)]));

      const [check, unnamed, wrongName] = await Promise.all([
        run('check', dir),
        run('import', dir, '--by', 'Ana'),
        run('import', dir, '--by', 'Ana', '--database', 'producao'),
      ]);
      expect(check).toMatchObject({ code: 0, output: expect.stringContaining(slug) });
      expect(unnamed).toMatchObject({ code: 1, output: expect.stringContaining('Uso:') });
      expect(wrongName).toMatchObject({ code: 1, output: expect.stringContaining('e não "producao"') });
      expect(await run('import', dir, '--by', 'Ana', '--database', database)).toMatchObject({ code: 0 });
      expect(await run('review', dir, '--by', 'Bia', '--database', database)).toMatchObject({ code: 0 });
      expect(await run('publish', dir, '--database', database)).toMatchObject({ code: 0, output: expect.stringContaining('Oferecida como simulado: sim') });
      expect(await run('withdraw', slug, '--database', database)).toMatchObject({ code: 0 });
    }, 30_000);
  });
});
