// Os fluxos do aluno contra a pilha local, com o código do app (sessão, cliente HTTP, outbox, comandos e
// arquivos). Os passos são em ordem: cada um depende do anterior.
/* global test, expect, afterAll */
const { Buffer } = require('node:buffer');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { apiGet, apiPost, session } = require('@/core/api/http');
const { postUploadForm } = require('@/core/api/upload');
const { wipeDeviceData } = require('@/core/account/device-data');
const { grantEssayConsent } = require('@/core/consent/essay-ai');
const { library } = require('@/core/content/instance');
const { syncContent } = require('@/core/content/sync');
const { getOutboxRow, listOutbox } = require('@/core/outbox/instance');
const { startOutboxTriggers } = require('@/core/outbox/triggers');
const { loadAttempt, saveProgress } = require('@/core/storage/mock-attempt');
const { readProgress, refreshProgress } = require('@/core/study/progress');
const { prepareAccountDeletion, requestAccountDeletion } = require('@/features/account/commands/request-account-deletion.command');
const { submitEssay } = require('@/features/essay/commands/submit-essay.command');
const { submitFeedback } = require('@/features/feedback/commands/submit-feedback.command');
const { completeMockExam } = require('@/features/mock-exams/commands/complete-mock-exam.command');
const { discardMockExam, startMockExam } = require('@/features/mock-exams/commands/start-mock-exam.command');
const { withoutAnswerKey } = require('@/features/mock-exams/queries/attempt.mapper');
const { answerQuestion } = require('@/features/questions/commands/answer-question.command');
const { File, Directory, Paths } = require('expo-file-system');
const SecureStore = require('expo-secure-store');
const paginaDeExclusao = require('../../web/excluir-conta/fluxo');

const SUB = process.env.E2E_SUB;
const USER_ID = process.env.E2E_USER_ID;
const API = 'https://api.e2e.internal';
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
);

/** Repete a leitura até valer: as projeções e os Workers respondem depois do 202. */
async function until(what, read, done, ms = 45_000) {
  const limit = Date.now() + ms;
  for (;;) {
    let value;
    let failure;
    try {
      value = await read();
      if (done(value)) return value;
    } catch (error) {
      failure = error;
    }
    if (Date.now() > limit) throw new Error(`esperei ${what}: ${failure ? failure.message : JSON.stringify(value)}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

async function idToken(provider, sub, extras = {}) {
  const response = await fetch(`https://www.googleapis.com/e2e/token?${new URLSearchParams({ provider, sub, ...extras })}`);
  return (await response.json()).idToken;
}

/** A consulta dos relatos, como a equipe a faz: com a chave própria, e não com um login de aluno. */
async function teamFeedback(key = process.env.E2E_TEAM_KEY) {
  const response = await fetch(`${API}/v1/team/feedback`, { headers: { authorization: `Bearer ${key}` } });
  return { status: response.status, body: await response.json() };
}

/** Objetos do aluno no bucket das fotos, conferidos fora do app. */
const storedPhotos = () => Number(execFileSync('node', ['/app/e2e/listar-fotos.mjs', `essays/${USER_ID}/`]).toString().trim());

const delivered = (route) =>
  until(
    `o envio de ${route}`,
    async () => (await listOutbox(USER_ID)).filter((row) => row.route === route),
    (rows) => rows.length > 0 && rows.every((row) => row.state === 'received'),
  );

function photo(name) {
  const file = path.join(os.tmpdir(), name);
  fs.writeFileSync(file, JPEG);
  return pathToFileURL(file).href;
}

let stopTriggers = () => undefined;
afterAll(() => stopTriggers());

test('login com a Apple cria a conta e o logout a esquece', async () => {
  await session.signIn('apple', await idToken('apple', `maca-${SUB}`), 'apple-teste');
  expect(session.getState().status).toBe('signedIn');
  expect(session.getState().userId).not.toBe(USER_ID);
  await session.signOut();
  expect(session.getState()).toEqual({ status: 'signedOut', reason: 'none' });
  expect(SecureStore.values.size).toBe(0);
});

test('login com o Google, sessão guardada e renovação do token', async () => {
  session.onAccountDeleted(wipeDeviceData);
  await session.signIn('google', await idToken('google', SUB));
  expect(session.getState()).toEqual({ status: 'signedIn', userId: USER_ID });
  stopTriggers = startOutboxTriggers(USER_ID);

  await session.restore();
  expect(await session.refresh()).toEqual(expect.any(String));

  const entitlements = await apiGet('/v1/me/entitlements');
  expect(entitlements).toMatchObject({ plan: 'PREMIUM', essayQuota: { limit: 5, used: 0 } });
});

test('questões no app: o pacote do build vem vazio e o acervo chega pela sincronização', async () => {
  expect(await library.revision()).toBe(0);
  expect(await syncContent(library, (path) => apiGet(path))).toBe(true);
  expect(await library.revision()).toBeGreaterThan(0);
  expect(await syncContent(library, (path) => apiGet(path))).toBe(false);
  expect(await library.practiceQuestions({ exam: 'enem' })).toHaveLength(4);
});

test('treino: responde com o acervo do aparelho e o servidor devolve o progresso', async () => {
  const refs = await library.practiceQuestions({ exam: 'enem' });
  for (const [index, { questionId }] of refs.slice(0, 2).entries()) {
    const question = await library.practiceQuestion(questionId);
    await answerQuestion(USER_ID, {
      questionId,
      selectedOption: index === 0 ? question.correctOption : 'A',
      answerKeyVersion: question.answerKeyVersion,
    });
  }
  expect(await delivered('answer-question')).toHaveLength(2);

  await until('o progresso das questões', () => apiGet('/v1/me/question-progress'), (v) => v.items.length === 2);
  await refreshProgress(USER_ID);
  const progress = await readProgress(USER_ID);
  expect(progress.map((entry) => entry.unsynced)).toEqual([false, false]);
  expect(progress.filter((entry) => entry.review !== null)).toHaveLength(1);
  await until('o desempenho', () => apiGet('/v1/me/performance'), (v) => v.questions.total.answered === 2 && v.questions.total.correct === 1);
});

test('simulado: baixa a imagem, responde, envia e recebe o resultado', async () => {
  const [offered] = await library.examPapers('enem');
  const { paper, questions } = await library.paper(offered.paperId);
  const progress = [];
  await startMockExam({
    userId: USER_ID,
    paper,
    questions: questions.map(withoutAnswerKey),
    foreignLanguage: null,
    onProgress: (done, total) => progress.push([done, total]),
  });
  expect(progress.at(-1)).toEqual([1, 1]);

  const attempt = await loadAttempt(USER_ID);
  const imageId = attempt.questions[1].statement.find((block) => block.kind === 'image').assetId;
  expect(new File(new Directory(Paths.document, 'content-assets'), imageId).exists).toBe(true);

  const [first, second, third] = attempt.questions;
  saveProgress(USER_ID, { answers: { [first.questionId]: 'B', [second.questionId]: 'B', [third.questionId]: 'A' }, index: 3 });
  await completeMockExam(USER_ID, await loadAttempt(USER_ID), new Date());
  await delivered('complete-mock-exam');

  const view = await until('o resultado do simulado', () => apiGet(`/v1/mock-exams/${attempt.mockExamId}`), (v) => v.status !== 'processing');
  expect(view.status).toBe('completed');
  expect(view.result).toMatchObject({ correct: 2, total: 4 });
  expect(view.result.wrong.map((item) => item.selectedOption)).toEqual(['A', null]);

  const history = await until('o histórico', () => apiGet('/v1/me/mock-exams'), (h) => h.items.length === 1);
  expect(history.items[0].mockExamId).toBe(attempt.mockExamId);
  await until('o simulado no desempenho', () => apiGet('/v1/me/performance'), (v) => v.mockExams.completed === 1);
  discardMockExam(USER_ID);
  expect(await loadAttempt(USER_ID)).toBeNull();
});

test('relato de problema: vai pelo outbox, e a equipe lê sem saber quem é o aluno', async () => {
  const [{ questionId }] = await library.practiceQuestions({ exam: 'enem' });
  const question = await library.practiceQuestion(questionId);
  const reported = { questionId, answerKeyVersion: question.answerKeyVersion, selectedOption: 'A' };
  await submitFeedback(USER_ID, { reason: 'answer_key', message: 'EXEMPLO: o gabarito parece errado', question: reported, screen: 'practice' });
  await submitFeedback(USER_ID, { reason: 'other', message: 'EXEMPLO: comentário geral', question: null, screen: 'settings' });
  expect(await delivered('submit-feedback')).toHaveLength(2);

  const { status, body } = await teamFeedback();
  expect(status).toBe(200);
  expect(body.items.map((item) => item.reason).sort()).toEqual(['answer_key', 'other']);
  const about = body.items.find((item) => item.question);
  const { year, stage, number } = question;
  expect(about.question).toMatchObject({ ...reported, location: { exam: 'enem', year, stage, number } });
  expect(about.context).toMatchObject({ screen: 'practice', platform: 'android', contentRevision: await library.revision() });
  expect(JSON.stringify(body)).not.toContain(USER_ID);

  // Só a chave da equipe abre a consulta; o token de um aluno não vale.
  const login = await fetch(`${API}/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'google', idToken: await idToken('google', SUB) }),
  });
  expect((await teamFeedback((await login.json()).accessToken)).status).toBe(401);
});

test('redação por foto: aceite, envio de duas páginas, correção e fotos apagadas', async () => {
  const { consents } = await apiGet('/v1/me/consents');
  const consent = consents.find((item) => item.purpose === 'essay_ai');
  expect(consent.granted).toBe(false);
  expect(await grantEssayConsent(USER_ID, consent.requiredVersion)).toBe('received');

  const themes = await apiGet('/v1/essay-themes?exam=enem');
  const theme = await apiGet(`/v1/essay-themes/${themes.items[0].themeId}`);
  const { commandId, essayId } = await submitEssay(USER_ID, { themeId: theme.themeId, photos: [photo('p1.jpg'), photo('p2.jpg')] });
  await until('o envio da redação', () => getOutboxRow(commandId), (row) => row?.state === 'received' || row?.state === 'failed');
  expect((await getOutboxRow(commandId)).lastErrorCode).toBeNull();

  const view = await until('a correção', () => apiGet(`/v1/essays/${essayId}`), (v) => v.status !== 'processing');
  expect(view).toMatchObject({ status: 'completed', failure: null });
  expect(view.transcript).toContain('redação simulada');
  expect(view.result.criteria).toHaveLength(5);

  const list = await apiGet('/v1/me/essays');
  expect(list.items.map((item) => item.essayId)).toContain(essayId);
  await until('as fotos saírem do armazenamento', async () => storedPhotos(), (count) => count === 0);
  expect((await apiGet('/v1/me/entitlements')).essayQuota.used).toBe(1);
  await until('a redação no desempenho', () => apiGet('/v1/me/performance'), (v) => v.essays.corrected === 1);
});

test('exclusão da conta: apaga no aparelho e no servidor, inclusive foto sem envio', async () => {
  // Uma página enviada sem o comando, como quando o app fecha no meio: só a exclusão a alcança.
  const uri = photo('sobra.jpg');
  const ticket = await apiPost('/v1/essay-uploads', { essayId: randomUUID(), page: 1, sizeBytes: JPEG.length });
  await postUploadForm(ticket, { uri, name: 'pagina-1.jpg' });
  expect(storedPhotos()).toBe(1);

  await requestAccountDeletion(await prepareAccountDeletion());
  expect(session.getState()).toEqual({ status: 'signedOut', reason: 'deleted' });
  expect(SecureStore.values.size).toBe(0);
  expect(await listOutbox(USER_ID)).toEqual([]);
  expect(new Directory(Paths.document, 'essay-photos', USER_ID).exists).toBe(false);
  expect(new Directory(Paths.document, 'view-copy', USER_ID).exists).toBe(false);

  await until('a foto sair do armazenamento', async () => storedPhotos(), (count) => count === 0);
  // Com o mesmo login, depois de terminada a exclusão, nasce uma conta nova e vazia.
  await until('a exclusão terminar', async () => session.signIn('google', await idToken('google', SUB)).then(() => session.getState().userId), (id) => id !== USER_ID);
  expect((await apiGet('/v1/me/mock-exams')).items).toEqual([]);
  expect((await apiGet('/v1/me/question-progress')).items).toEqual([]);
  expect((await teamFeedback()).body.items).toEqual([]);
});

test('exclusão pela web: as regras da página apagam a conta que o app criou com a Apple', async () => {
  const page = await fetch(`${API}/excluir-conta/`);
  expect(page.status).toBe(200);
  expect(page.headers.get('content-security-policy')).toContain("script-src 'self'");
  const config = await (await fetch(`${API}/excluir-conta/config.json`)).json();
  expect(config).toMatchObject({ googleClientId: 'e2e.apps.googleusercontent.com', appleClientId: 'e2e.web.apple' });

  // O que a página faz na volta do provedor, com o identificador da web como audiência.
  const excluirPelaWeb = async (sub) => {
    const saved = { provedor: 'apple', estado: randomUUID(), nonce: randomUUID() };
    const token = await idToken('apple', sub, { aud: config.appleClientId, nonce: saved.nonce });
    const back = paginaDeExclusao.lerRetorno(`#${new URLSearchParams({ id_token: token, state: saved.estado })}`, saved);
    return paginaDeExclusao.excluirConta({ api: API, ...back, buscar: fetch, novoId: randomUUID, agora: () => new Date() });
  };
  expect(await excluirPelaWeb(`maca-${SUB}`)).toBe('pedida');
  await until('a conta da Apple sumir', () => excluirPelaWeb(`maca-${SUB}`), (result) => result === 'sem-conta');
});
