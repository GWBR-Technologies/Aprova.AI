// Rodada com um acervo de verdade: E2E_ACERVO=<pasta> ./infra/e2e/rodar.sh. O pacote gerado dele vai no "build" do
// app. Nenhum conteúdo de prova fica neste arquivo: o que se espera sai das pastas montadas em /acervo.
/* global test, expect, afterAll */
const fs = require('node:fs');

const { apiGet, session } = require('@/core/api/http');
const { wipeDeviceData } = require('@/core/account/device-data');
const { library } = require('@/core/content/instance');
const { syncContent } = require('@/core/content/sync');
const { listOutbox } = require('@/core/outbox/instance');
const { startOutboxTriggers } = require('@/core/outbox/triggers');
const { loadAttempt, saveProgress } = require('@/core/storage/mock-attempt');
const { prepareAccountDeletion, requestAccountDeletion } = require('@/features/account/commands/request-account-deletion.command');
const { completeMockExam } = require('@/features/mock-exams/commands/complete-mock-exam.command');
const { discardMockExam, startMockExam } = require('@/features/mock-exams/commands/start-mock-exam.command');
const { languagesOf, withoutAnswerKey } = require('@/features/mock-exams/queries/attempt.mapper');

const SUB = process.env.E2E_SUB;
const USER_ID = process.env.E2E_USER_ID;

const provas = fs
  .readdirSync('/acervo')
  .filter((nome) => fs.existsSync(`/acervo/${nome}/content.json`))
  .map((nome) => JSON.parse(fs.readFileSync(`/acervo/${nome}/content.json`, 'utf8')))
  .filter((conteudo) => conteudo.kind === 'exam-paper');
const liberadas = provas.flatMap((prova) => prova.questions.filter((questao) => questao.licenseStatus === 'cleared'));
const temImagem = (questao) => [...questao.statement, ...questao.options.flatMap((opcao) => opcao.content)].some((bloco) => bloco.kind === 'image');
const valendo = liberadas.filter((questao) => questao.answerKey.correctOption !== null);

async function until(what, read, done, ms = 60_000) {
  const limit = Date.now() + ms;
  for (;;) {
    const value = await read().catch((error) => error);
    if (!(value instanceof Error) && done(value)) return value;
    if (Date.now() > limit) throw new Error(`esperei ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

async function idToken(sub) {
  const response = await fetch(`https://www.googleapis.com/e2e/token?provider=google&sub=${sub}`);
  return (await response.json()).idToken;
}

let stopTriggers = () => undefined;
afterAll(() => stopTriggers());

test('o pacote do build abre sem conexão, com todas as questões liberadas', async () => {
  const inicio = Date.now();
  expect(await library.revision()).toBeGreaterThan(0);
  console.info(`primeira importação no Node: ${Date.now() - inicio} ms`);

  const refs = [];
  for (const exam of new Set(provas.map((prova) => prova.exam))) refs.push(...(await library.practiceQuestions({ exam })));
  expect(refs).toHaveLength(valendo.length);
  expect(refs.filter((ref) => ref.requiresConnection)).toHaveLength(valendo.filter(temImagem).length);
  console.info(`${provas.length} provas, ${refs.length} questões no treino, ${valendo.filter(temImagem).length} com imagem`);
});

test('com conexão, o servidor não tem nada além do pacote', async () => {
  session.onAccountDeleted(wipeDeviceData);
  await session.signIn('google', await idToken(SUB));
  stopTriggers = startOutboxTriggers(USER_ID);
  expect(await syncContent(library, (path) => apiGet(path))).toBe(false);
});

test('simulado dos dois dias do ano mais recente: baixa as imagens e corrige pelo gabarito', async () => {
  const ofertas = await library.examPapers('enem');
  expect(ofertas.length).toBeGreaterThan(0);
  const recentes = ofertas.filter((oferta) => oferta.year === ofertas[0].year);
  for (const [ordem, oferta] of recentes.entries()) {
    const { paper, questions } = await library.paper(oferta.paperId);
    const passos = [];
    const inicio = Date.now();
    await startMockExam({
      userId: USER_ID,
      paper,
      questions: questions.map(withoutAnswerKey),
      foreignLanguage: languagesOf(questions)[0] ?? null,
      onProgress: (done, total) => passos.push([done, total]),
    });
    const [baixadas, total] = passos.at(-1) ?? [0, 0];
    expect(baixadas).toBe(total);

    const attempt = await loadAttempt(USER_ID);
    const gabarito = new Map(questions.map((questao) => [questao.questionId, questao.correctOption]));
    const answers = Object.fromEntries(
      attempt.questions.flatMap(({ questionId }) => (gabarito.get(questionId) ? [[questionId, gabarito.get(questionId)]] : [])),
    );
    saveProgress(USER_ID, { answers, index: 0 });
    await completeMockExam(USER_ID, await loadAttempt(USER_ID), new Date());
    await until(
      'o envio do simulado',
      () => listOutbox(USER_ID),
      (rows) => rows.every((row) => row.state === 'received'),
    );
    const view = await until('o resultado', () => apiGet(`/v1/mock-exams/${attempt.mockExamId}`), (v) => v.status !== 'processing');
    expect(view.status).toBe('completed');
    expect(view.result.correct).toBe(Object.keys(answers).length);
    console.info(
      `${paper.year}, ${paper.stage}: ${attempt.questions.length} questões, ${total} imagens em ${Date.now() - inicio} ms, ${view.result.correct} de ${view.result.total} certas`,
    );
    await until('o histórico', () => apiGet('/v1/me/mock-exams'), (h) => h.items.length === ordem + 1);
    discardMockExam(USER_ID);
  }
});

test('exclusão da conta no fim, para a conferência no servidor', async () => {
  await requestAccountDeletion(await prepareAccountDeletion());
  expect(session.getState()).toEqual({ status: 'signedOut', reason: 'deleted' });
  await until('a exclusão terminar', async () => session.signIn('google', await idToken(SUB)).then(() => session.getState().userId), (id) => id !== USER_ID);
});
