// Gerador de carga, sem bibliotecas. Uso: node carga.mjs <leitura|acervo|resposta> ou carga.mjs redacao <n> <MiB>
// Lê de /dados os alunos criados pelo rodar.sh e escreve uma linha de resultado por degrau.
import { Buffer } from 'node:buffer';
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const API = 'https://api.e2e.internal/v1';
const users = readFileSync('/dados/alunos.txt', 'utf8').trim().split('\n');

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const tokens = new Map();
/** O mesmo token de acesso que a API emite; assinar aqui evita medir o limite de tentativas de login. */
function token(userId) {
  if (!tokens.has(userId)) {
    const now = Math.floor(Date.now() / 1000);
    const claims = { sub: userId, iss: process.env.JWT_ISSUER, aud: process.env.JWT_AUDIENCE, iat: now, exp: now + 3600 };
    const head = `${encode({ alg: 'HS256' })}.${encode(claims)}`;
    tokens.set(userId, `${head}.${createHmac('sha256', process.env.JWT_SECRET).update(head).digest('base64url')}`);
  }
  return tokens.get(userId);
}

const headers = (userId) => ({ authorization: `Bearer ${token(userId)}`, 'content-type': 'application/json' });
const get = (userId, path) => fetch(`${API}${path}`, { headers: headers(userId) });
const post = (userId, path, body) => fetch(`${API}${path}`, { method: 'POST', headers: headers(userId), body: JSON.stringify(body) });
const command = (payload) => ({ commandId: randomUUID(), issuedAt: new Date().toISOString(), payload });
const pick = (list, index) => list[index % list.length];

/** Cada cenário devolve a função que faz o pedido número `index`. */
const scenarios = {
  // Abrir o app e navegar com o acervo no aparelho: conta, desempenho, progresso, histórico, conferência de
  // mudanças no acervo (quase sempre vazia) e a imagem de uma questão.
  async leitura() {
    const first = await (await get(users[0], '/content/changes?since=0&schema=1')).json();
    const image = first.questions.flatMap((q) => q.statement).find((block) => block.kind === 'image').assetId;
    const mix = [
      (u) => get(u, '/me/entitlements'),
      (u) => get(u, '/me/performance'),
      (u) => get(u, '/me/question-progress'),
      (u) => get(u, '/me/mock-exams'),
      (u) => get(u, `/content/changes?since=${first.revision}&schema=1`),
      (u) => get(u, `/content-assets/${image}`),
    ];
    return (index) => pick(mix, index)(pick(users, index * 7));
  },
  // Primeira sincronização com o app sem o pacote: páginas do acervo inteiro (900 questões), o pedido mais pesado.
  async acervo() {
    return (index) => get(pick(users, index), '/content/changes?since=0&schema=1');
  },
  // O pedido mais frequente do estudo: uma resposta do treino.
  async resposta() {
    const { items } = await (await get(users[0], '/questions?exam=enem&limit=50')).json();
    return (index) => {
      const question = pick(items, index);
      const payload = { questionId: question.questionId, selectedOption: 'A', answerKeyVersion: question.answerKeyVersion };
      return post(pick(users, index), '/commands/answer-question', command(payload));
    };
  },
};

/** Dispara `rate` pedidos por segundo durante `seconds`, sem esperar os anteriores (carga aberta). */
async function step({ name, rate, seconds }) {
  const request = await scenarios[name]();
  const times = [];
  const failures = {};
  const pending = new Set();
  let index = Math.floor(Math.random() * 1_000_000);
  let sent = 0;
  let dropped = 0;
  const started = performance.now();
  while (performance.now() - started < seconds * 1000) {
    const due = Math.floor(((performance.now() - started) / 1000) * rate);
    for (; sent + dropped < due; index++) {
      // Sem esta trava, um servidor saturado faria o gerador acumular pedidos até ficar sem memória.
      if (pending.size >= 2_000) {
        dropped++;
        continue;
      }
      sent++;
      const begun = performance.now();
      const done = request(index)
        .then(async (response) => {
          await response.arrayBuffer();
          if (response.ok) times.push(performance.now() - begun);
          else failures[response.status] = (failures[response.status] ?? 0) + 1;
        })
        .catch((error) => {
          const reason = error.cause?.code ?? error.name;
          failures[reason] = (failures[reason] ?? 0) + 1;
        })
        .finally(() => pending.delete(done));
      pending.add(done);
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  const elapsed = (performance.now() - started) / 1000;
  await Promise.all(pending);
  return { times, failures, sent, dropped, elapsed };
}

/** Sobe a carga em degraus até a resposta passar de 1 s no percentil 95, falhar mais de 1% ou não acompanhar. */
async function ramp(name) {
  const threads = 2;
  for (const rate of [25, 50, 100, 150, 200, 300, 400, 500, 650, 800, 1000, 1300, 1600, 2000]) {
    const parts = await Promise.all(
      Array.from(
        { length: threads },
        () =>
          new Promise((resolve, reject) => {
            const worker = new Worker(new URL(import.meta.url), { workerData: { name, rate: rate / threads, seconds: 20 } });
            worker.once('message', resolve);
            worker.once('error', reject);
          }),
      ),
    );
    const times = parts.flatMap((part) => part.times).sort((a, b) => a - b);
    const at = (quantile) => Math.round(times[Math.floor((times.length - 1) * quantile)] ?? 0);
    const failures = {};
    for (const part of parts) for (const [key, count] of Object.entries(part.failures)) failures[key] = (failures[key] ?? 0) + count;
    const failed = Object.values(failures).reduce((sum, count) => sum + count, 0);
    const dropped = parts.reduce((sum, part) => sum + part.dropped, 0);
    const elapsed = Math.max(...parts.map((part) => part.elapsed));
    const result = { cenario: name, alvo: rate, atendidos: Math.round(times.length / elapsed), p50: at(0.5), p95: at(0.95), p99: at(0.99), falhas: failed, descartados: dropped, motivos: failures };
    console.log(JSON.stringify(result));
    if (result.p95 > 1000 || (failed + dropped) / (times.length + failed + dropped) > 0.01) return;
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
}

/**
 * Redações em lote: cada aluno autoriza a IA, envia 4 páginas e o comando; depois se espera a correção de todas. O
 * envio das fotos vai direto ao armazenamento de teste, como em produção, sem passar pelo servidor medido.
 */
async function essays(count, pageBytes) {
  const { items } = await (await get(users[0], '/essay-themes?exam=enem')).json();
  const themeId = items[0].themeId;
  // Começa e termina como um JPEG; o meio não importa para a IA simulada.
  const page = Buffer.alloc(pageBytes, 0x11);
  page.set([0xff, 0xd8, 0xff, 0xe0]);
  page.set([0xff, 0xd9], pageBytes - 2);
  const expect = async (response, what) => {
    if (!response.ok) throw new Error(`${what}: ${response.status} ${await response.text()}`);
    return response.json();
  };
  const submit = async (userId) => {
    const { consents } = await expect(await get(userId, '/me/consents'), 'aceite');
    const version = consents.find((item) => item.purpose === 'essay_ai').requiredVersion;
    await expect(await post(userId, '/commands/record-consent', command({ purpose: 'essay_ai', version, granted: true })), 'aceite');
    const essayId = randomUUID();
    for (let number = 1; number <= 4; number++) {
      const ticket = await expect(await post(userId, '/essay-uploads', { essayId, page: number, sizeBytes: pageBytes }), 'autorização');
      const form = new FormData();
      for (const [name, value] of Object.entries(ticket.fields)) form.append(name, value);
      form.append('file', new Blob([page], { type: 'image/jpeg' }), `pagina-${number}.jpg`);
      const target = new URL(ticket.url);
      const sent = await fetch(`http://s3:9000${target.pathname}`, { method: 'POST', body: form });
      if (!sent.ok) throw new Error(`armazenamento: ${sent.status}`);
    }
    await expect(await post(userId, '/commands/submit-essay', command({ essayId, themeId, pageCount: 4 })), 'envio');
    return { userId, essayId };
  };

  const started = performance.now();
  const sent = [];
  // Alunos do fim da lista, que os outros cenários não usam para redação.
  for (let index = 0; index < count; index++) sent.push(await submit(users[users.length - 1 - index]));
  const submitted = performance.now();
  const statuses = {};
  const finished = [];
  let waiting = sent;
  while (waiting.length > 0 && performance.now() - submitted < 900_000) {
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    const next = [];
    for (const essay of waiting) {
      const response = await get(essay.userId, `/essays/${essay.essayId}`);
      const view = response.ok ? await response.json() : { status: 'processing' };
      if (view.status === 'processing') next.push(essay);
      else {
        const key = view.failure?.code ?? view.status;
        statuses[key] = (statuses[key] ?? 0) + 1;
        finished.push((performance.now() - started) / 1000);
      }
    }
    waiting = next;
  }
  const total = (performance.now() - started) / 1000;
  console.log(JSON.stringify({ cenario: 'redacao', enviadas: count, mibPorPagina: pageBytes / 1024 / 1024, segundosDeEnvio: Math.round((submitted - started) / 1000), segundosAteATodas: Math.round(total), porMinuto: Number(((finished.length / total) * 60).toFixed(1)), pendentes: waiting.length, resultados: statuses }));
}

if (!isMainThread) parentPort.postMessage(await step(workerData));
else if (process.argv[2] === 'redacao') await essays(Number(process.argv[3]), Number(process.argv[4]) * 1024 * 1024);
else await ramp(process.argv[2]);
