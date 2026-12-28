// App completo nesta máquina, sem conta externa: banco, fila, API, relay e Worker reais, com IA, armazenamento e
// login de teste. Ver README.md. Só usa o que vem no Node, para rodar antes de qualquer instalação.
import { Buffer } from 'node:buffer';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, copyFileSync, createReadStream, existsSync, mkdirSync, openSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const BACKEND = path.join(ROOT, 'backend');
const LOCAL = path.join(HERE, '.local');
const LOGS = path.join(LOCAL, 'registros');
const IMAGES = path.join(LOCAL, 'imagens');
const PACK = path.join(LOCAL, 'pacote-enem.json');
const STATE = path.join(LOCAL, 'estado.json');

const PORTS = { api: 38080, login: 34020, ia: 34010, armazenamento: 39000, postgres: 35432, redis: 36379, empacotador: 8081 }; // o Expo só abre o app na 8081
const METRICS = { api: 39464, relay: 39465, worker: 39466 };
const DATABASE = 'aprovaai_local';
const PG_USER = 'aprova_admin';
const databaseUrl = (name) => `postgres://${PG_USER}:so-local@127.0.0.1:${PORTS.postgres}/${name}`;
const API = `http://127.0.0.1:${PORTS.api}`;
const LOGIN = `http://127.0.0.1:${PORTS.login}`;
const STORAGE = `http://127.0.0.1:${PORTS.armazenamento}`;
const GOOGLE_CLIENT_ID = 'local.apps.googleusercontent.com';
// Quem chama este script por outro comando diz qual, para as mensagens mostrarem o que a pessoa deve digitar.
const COMMAND = process.env.APP_LOCAL_COMANDO ?? './infra/dev/app.sh';
const TEST_ACCOUNT = 'aluno-teste';

// Os três arquivos do acervo são um conjunto: os identificadores do banco são os mesmos do pacote.
const COLLECTION = {
  'pacote-enem.json': 'ae0305d9e28ab831aebf4ab7849e8e7923e628bb346c2305b176cfa9560f7b1e',
  'imagens.tar.gz': '420a110d8eb078f50a06dfaab804bf82144c05da2a1db5cd3aa9f1c5abe98b85',
  'banco-local.dump': '98101c1c266dbf6d4327134ebc75d1bf69f9790c783e6ddf98ac262a3ffc9bb4',
};
// O Safari abre sozinho os .gz que baixa e deixa só o .tar.
const OPENED = { 'imagens.tar.gz': { file: 'imagens.tar', hash: 'ee2bf80cdab7abedbd62d2d94607dc890ab78a8cacfedbcbb98559885f7aaa07' } };
const IMAGE_COUNT = 607;

const isMac = process.platform === 'darwin';

/** Erro com o que fazer a seguir: vai para a tela sem a pilha. */
class Stop extends Error {}

const step = (text) => console.log(`\n== ${text}`);
const info = (text) => console.log(`   ${text}`);

/** Saída de um comando, ou null se ele não existe ou falhou. */
function read(command, args, options = {}) {
  const { status, stdout } = spawnSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], ...options });
  return status === 0 ? stdout.trim() : null;
}

function run(command, args, options = {}) {
  const { status, error } = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (error || status !== 0) throw new Stop(`Falhou: ${command} ${args.join(' ')}`);
}

// O ambiente do terminal não passa para o servidor: uma chave de verdade exportada ali não pode chegar a ele.
function cleanEnv(extra) {
  const kept = {};
  for (const name of ['PATH', 'HOME', 'USER', 'TMPDIR']) if (process.env[name]) kept[name] = process.env[name];
  return { ...kept, LANG: 'en_US.UTF-8', ...extra };
}

// --- Banco e fila -----------------------------------------------------------------------------------------------

const compose = (...args) => ['compose', '-f', path.join(HERE, 'compose.yml'), ...args];

/** Pasta dos programas do Postgres 18 instalado na máquina, ou null. */
function postgresBin() {
  const candidates = [process.env.APP_LOCAL_PG_BIN, '/opt/homebrew/opt/postgresql@18/bin', '/usr/local/opt/postgresql@18/bin'];
  for (const dir of [...candidates, ...(process.env.PATH ?? '').split(path.delimiter)]) {
    if (dir && read(path.join(dir, 'postgres'), ['--version'])?.includes(' 18.')) return dir;
  }
  return null;
}

const redisServer = () => process.env.APP_LOCAL_REDIS ?? (read('redis-server', ['--version']) ? 'redis-server' : null);

/**
 * Docker, se estiver aberto; senão, os programas instalados. null quando não há nenhum dos dois.
 * Depois da primeira vez, vale o que foi usado: os dados de um não aparecem no outro.
 */
function services() {
  const { service } = readState();
  if (service !== 'maquina' && process.env.APP_LOCAL_SEM_DOCKER !== '1' && read('docker', ['info', '--format', '{{.ServerVersion}}']) && read('docker', ['compose', 'version'])) {
    return {
      id: 'docker',
      name: 'Docker',
      async start() {
        run('docker', compose('up', '-d', '--wait', '--quiet-pull'));
      },
      stop: () => run('docker', compose('stop')),
      erase: () => run('docker', compose('down', '--volumes')),
      pg: (program, args, options = {}) => ['docker', compose('exec', '-T', 'postgres', program, '-U', PG_USER, ...args), options],
      redis: (args) => ['docker', compose('exec', '-T', 'redis', 'redis-cli', ...args)],
    };
  }
  if (service === 'docker') return null;
  const bin = postgresBin();
  const redis = redisServer();
  if (!bin || !redis) return null;
  const data = path.join(LOCAL, 'postgres');
  const connection = ['-h', '127.0.0.1', '-p', String(PORTS.postgres), '-U', PG_USER];
  // O macOS pode combinar idioma e região num LANG que não existe (en_BR), e os dois se recusam a subir com ele.
  const env = cleanEnv({ LC_ALL: 'C' });
  const pgIsUp = () => read(path.join(bin, 'pg_isready'), connection) !== null;
  return {
    id: 'maquina',
    name: 'Postgres e Redis instalados na máquina',
    async start() {
      if (!existsSync(path.join(data, 'PG_VERSION'))) {
        run(path.join(bin, 'initdb'), ['-D', data, '-U', PG_USER, '-A', 'trust', '-E', 'UTF8', '--locale=C'], { stdio: 'ignore', env });
      }
      if (!pgIsUp()) {
        await requireFreePort('postgres');
        // O soquete fica numa pasta curta: o caminho dele tem limite de tamanho.
        const flags = `-p ${PORTS.postgres} -c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp`;
        run(path.join(bin, 'pg_ctl'), ['-D', data, '-l', path.join(LOGS, 'postgres.log'), '-o', flags, '-w', 'start'], { stdio: 'ignore', env });
      }
      if (!isAlive('redis')) {
        await requireFreePort('redis');
        const args = ['--port', String(PORTS.redis), '--bind', '127.0.0.1', '--dir', LOCAL, '--appendonly', 'yes', '--maxmemory-policy', 'noeviction'];
        startProcess('redis', redis, args, env, LOCAL);
        await waitFor('redis', async () => (await portInUse(PORTS.redis)));
      }
    },
    stop: async () => {
      await stopProcess('redis');
      if (pgIsUp()) run(path.join(bin, 'pg_ctl'), ['-D', data, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore' });
    },
    async erase() {
      // Apagar é um pedido ao banco e à fila, então os dois precisam estar no ar.
      if (!existsSync(path.join(data, 'PG_VERSION'))) return;
      await this.start();
      run(path.join(bin, 'dropdb'), [...connection, '--if-exists', '--force', DATABASE]);
      run(redis.replace(/redis-server$/, 'redis-cli'), ['-p', String(PORTS.redis), 'flushall'], { stdio: 'ignore' });
    },
    pg: (program, args, options = {}) => [path.join(bin, program), [...connection, ...args], options],
  };
}

function requireServices() {
  const found = services();
  if (found) return found;
  if (readState().service === 'docker') throw new Stop('Da outra vez foi usado o Docker, e os dados estão nele. Abra o Docker Desktop e rode de novo.');
  throw new Stop(
    `Falta o banco e a fila. Escolha um dos dois:
   a) Se você usa o Docker Desktop, abra-o e espere ele dizer que está rodando.
   b) Sem Docker: brew install postgresql@18 redis
      (não é preciso iniciar nenhum dos dois: este comando cuida disso)`,
  );
}

// --- Processos --------------------------------------------------------------------------------------------------

const readState = () => (existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { processes: {} });
function updateState(change) {
  const state = readState();
  change(state);
  writeFileSync(STATE, JSON.stringify(state, null, 2), { mode: 0o600 });
}

/** O número do processo pode ter sido reaproveitado por outro programa: confere também o comando. */
function isAlive(name) {
  const known = readState().processes[name];
  return Boolean(known && read('ps', ['-ww', '-p', String(known.pid), '-o', 'command='])?.includes(known.mark));
}

function startProcess(name, command, args, env, cwd = BACKEND) {
  const log = openSync(path.join(LOGS, `${name}.log`), 'w');
  const child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', log, log] });
  child.on('error', () => undefined); // aparece como processo parado em waitFor
  child.unref();
  closeSync(log);
  // Só o nome do arquivo: o ps troca os acentos do caminho.
  const mark = path.basename(args.findLast((arg) => /\.m?[jt]s$|\/cli$/.test(arg)) ?? command);
  updateState((state) => (state.processes[name] = { pid: child.pid, mark }));
}

async function stopProcess(name) {
  if (isAlive(name)) {
    const { pid } = readState().processes[name];
    process.kill(pid, 'SIGTERM');
    for (let i = 0; i < 100 && isAlive(name); i += 1) await wait(200);
    if (isAlive(name)) process.kill(pid, 'SIGKILL');
  }
  if (readState().processes[name]) updateState((state) => delete state.processes[name]);
}

const answers = (port, host) =>
  new Promise((resolve) => {
    const probe = connect({ port, host });
    probe.once('connect', () => {
      probe.destroy();
      resolve(true);
    });
    probe.once('error', () => resolve(false));
  });

/** Só tentar escutar não basta: o macOS deixa, mesmo com outro programa atendendo em todos os endereços. */
const portInUse = async (port) => (await answers(port, '127.0.0.1')) || (await answers(port, '::1'));

async function requireFreePort(name) {
  const port = PORTS[name];
  if (!(await portInUse(port))) return;
  const owner = read('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fc'])?.match(/^c(.+)$/m)?.[1];
  throw new Stop(`A porta ${port} (${name}) já está em uso${owner ? ` por "${owner}"` : ''}. Feche esse programa e rode de novo.`);
}

const lastLines = (name) => readFileSync(path.join(LOGS, `${name}.log`), 'utf8').trim().split('\n').slice(-15).join('\n');

async function waitFor(name, isReady, seconds = 60) {
  for (let i = 0; i < seconds * 4; i += 1) {
    // Primeiro o processo: a resposta pode vir de outro programa na mesma porta.
    if (!isAlive(name)) break;
    if (await isReady().catch(() => false)) return;
    await wait(250);
  }
  throw new Stop(`"${name}" não subiu. Fim do registro dele (${path.join(LOGS, `${name}.log`)}):\n\n${lastLines(name)}`);
}

const logHas = (name, text) => async () => readFileSync(path.join(LOGS, `${name}.log`), 'utf8').includes(text);

// --- Preparação -------------------------------------------------------------------------------------------------

function sha256Of(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(file).on('error', reject).on('data', (chunk) => hash.update(chunk)).on('end', () => resolve(hash.digest('hex')));
  });
}

const hasImages = () => existsSync(IMAGES) && readdirSync(IMAGES).length >= IMAGE_COUNT;

/** Caminho e resumo esperado de um arquivo do acervo, como ele estiver na pasta. */
function collectionFile(dir, file) {
  const options = [{ file, hash: COLLECTION[file] }, OPENED[file]].filter(Boolean);
  const found = options.find((option) => existsSync(path.join(dir, option.file)));
  return found && { path: path.join(dir, found.file), hash: found.hash };
}

/** Pasta com os três arquivos: a indicada, ou a de downloads. */
function collectionFolder(chosen) {
  const downloads = path.join(os.homedir(), 'Downloads');
  const folders = chosen ? [path.resolve(chosen)] : [path.join(downloads, 'acervo-enem'), downloads];
  const missingIn = (dir) => Object.keys(COLLECTION).filter((file) => !collectionFile(dir, file));
  const found = folders.find((dir) => missingIn(dir).length === 0);
  if (found) return found;
  const missing = missingIn(folders.at(-1));
  throw new Stop(
    `Faltam arquivos do acervo do Enem em ${folders.at(-1)}: ${missing.join(', ')}.
   Baixe os três (${Object.keys(COLLECTION).join(', ')}) para a mesma pasta, com esses nomes.
   Se estiverem em outro lugar: ${COMMAND} --acervo /caminho/da/pasta`,
  );
}

async function prepareCollection(chosen) {
  if (existsSync(PACK) && hasImages() && existsSync(path.join(LOCAL, 'banco-local.dump'))) return;
  step('Questões do Enem (só na primeira vez)');
  const folder = collectionFolder(chosen);
  for (const file of Object.keys(COLLECTION)) {
    const found = collectionFile(folder, file);
    if ((await sha256Of(found.path)) !== found.hash) throw new Stop(`${found.path} está incompleto ou é de outra versão. Baixe de novo.`);
  }
  run('tar', ['-xf', collectionFile(folder, 'imagens.tar.gz').path, '-C', LOCAL]);
  if (!hasImages()) throw new Stop('As imagens não foram descompactadas por inteiro. Confira o espaço em disco e rode de novo.');
  copyFileSync(path.join(folder, 'banco-local.dump'), path.join(LOCAL, 'banco-local.dump'));
  copyFileSync(path.join(folder, 'pacote-enem.json'), PACK);
  info('10 provas, 925 questões e 607 imagens conferidas.');
}

/** Instala o que o package-lock.json pede, só quando ele mudou desde a última instalação. */
function installPackages(dir, label, extra = []) {
  const installed = path.join(dir, 'node_modules', '.package-lock.json');
  if (existsSync(installed) && statSync(installed).mtimeMs >= statSync(path.join(dir, 'package-lock.json')).mtimeMs) return;
  step(`Bibliotecas ${label} (alguns minutos na primeira vez)`);
  run('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error', ...extra], { cwd: dir });
}

function prepareDatabase(service) {
  const query = (database, sql) => read(...service.pg('psql', ['-d', database, '-Atc', sql]));
  // Os papéis são do servidor inteiro, e não do banco: a cópia só traz as permissões deles.
  for (const role of ['aprova_api', 'aprova_worker']) {
    if (query('postgres', `SELECT 1 FROM pg_roles WHERE rolname = '${role}'`) !== '1') {
      run(...service.pg('psql', ['-q', '-d', 'postgres', '-c', `CREATE ROLE ${role} NOLOGIN`]));
    }
  }
  if (query('postgres', `SELECT 1 FROM pg_database WHERE datname = '${DATABASE}'`) !== '1') {
    step('Banco com as provas');
    run(...service.pg('createdb', [DATABASE]));
    const dump = openSync(path.join(LOCAL, 'banco-local.dump'), 'r');
    try {
      run(...service.pg('pg_restore', ['--no-owner', '--exit-on-error', '--single-transaction', '-d', DATABASE], { stdio: [dump, 'inherit', 'inherit'] }));
    } catch (error) {
      // Um banco pela metade seria tomado por pronto na próxima vez.
      run(...service.pg('dropdb', [DATABASE]));
      throw error;
    } finally {
      closeSync(dump);
    }
  }
  run(process.execPath, ['src/bootstrap/migrate.ts'], { cwd: BACKEND, stdio: ['ignore', 'ignore', 'inherit'], env: cleanEnv({ NODE_ENV: 'development', DATABASE_URL: databaseUrl(DATABASE) }) });
}

// --- Servidor ---------------------------------------------------------------------------------------------------

const SERVER = ['login', 'armazenamento', 'ia', 'api', 'relay', 'worker'];

function jwtSecret() {
  if (!readState().jwtSecret) updateState((state) => (state.jwtSecret = randomBytes(32).toString('hex')));
  return readState().jwtSecret;
}

async function startServer() {
  for (const name of SERVER) await stopProcess(name);
  for (const name of ['login', 'armazenamento', 'ia', 'api']) await requireFreePort(name);

  const support = path.join(ROOT, 'infra', 'e2e', 'apoio');
  const common = {
    NODE_ENV: 'development',
    DATABASE_URL: databaseUrl(DATABASE),
    REDIS_URL: `redis://127.0.0.1:${PORTS.redis}`,
    STORAGE_ENDPOINT: STORAGE,
    STORAGE_REGION: 'local',
    STORAGE_ACCESS_KEY_ID: 'local',
    STORAGE_SECRET_ACCESS_KEY: 'local',
    PHOTO_BUCKET_NAME: 'fotos',
  };
  const node = (name, args, env) => startProcess(name, process.execPath, args, cleanEnv(env));

  node('login', [path.join(support, 'idp-falso.mjs')], {
    E2E_HTTP_PORT: PORTS.login,
    E2E_GOOGLE_CLIENT_ID: GOOGLE_CLIENT_ID,
    E2E_APPLE_CLIENT_ID: 'com.gwbrtechnologies.aprovaai',
  });
  node('armazenamento', [path.join(support, 's3-falso.mjs')], { S3_HTTP_PORT: PORTS.armazenamento });
  node('ia', ['test/fake-ai/run.ts'], { NODE_ENV: 'development', FAKE_AI_PORT: PORTS.ia });
  await waitFor('login', async () => (await fetch(`${LOGIN}/auth/keys`)).ok);
  // O armazenamento de teste vive na memória, então o bucket é criado a cada vez.
  await waitFor('armazenamento', async () => (await fetch(`${STORAGE}/fotos`, { method: 'PUT' })).ok);
  await waitFor('ia', logHas('ia', 'IA simulada em'));

  node('api', ['--import', new URL('./apoio/login-local.mjs', import.meta.url).href, 'src/bootstrap/api.ts'], {
    ...common,
    PORT: PORTS.api,
    METRICS_PORT: METRICS.api,
    LOGIN_LOCAL_URL: LOGIN,
    JWT_SECRET: jwtSecret(),
    JWT_ISSUER: 'aprovaai-local',
    JWT_AUDIENCE: 'aprovaai-app',
    GOOGLE_CLIENT_IDS: GOOGLE_CLIENT_ID,
    APPLE_CLIENT_ID: 'com.gwbrtechnologies.aprovaai',
    CONTENT_BUCKET_NAME: 'provas',
    CONTENT_CACHE_DIR: IMAGES,
  });
  node('relay', ['src/bootstrap/relay.ts'], { ...common, METRICS_PORT: METRICS.relay });
  node('worker', ['src/bootstrap/worker.ts'], {
    ...common,
    METRICS_PORT: METRICS.worker,
    AI_FAKE_URL: `http://127.0.0.1:${PORTS.ia}/v1`,
    AI_PROMPT_VERSION: 'enem-v1',
    AI_MODEL: 'ia-simulada',
    AI_TIMEOUT_MS: 60_000,
    AI_PRICE_INPUT_PER_M: 1,
    AI_PRICE_CACHED_INPUT_PER_M: 1,
    AI_PRICE_OUTPUT_PER_M: 1,
  });
  await waitFor('api', async () => (await fetch(`${API}/readyz`)).ok);
  await waitFor('relay', logHas('relay', 'Relay do outbox iniciado'));
  await waitFor('worker', logHas('worker', 'Workers iniciados'));
}

async function post(url, body, token) {
  const headers = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!response.ok) throw new Stop(`${new URL(url).pathname} respondeu ${response.status}`);
  return response.json();
}

/** Entra uma vez com a conta de teste, para ela existir, e libera o Premium por um ano. */
async function prepareTestAccount() {
  const { idToken } = await (await fetch(`${LOGIN}/e2e/token?provider=google&sub=${TEST_ACCOUNT}`)).json();
  const { accessToken } = await post(`${API}/v1/auth/login`, { provider: 'google', idToken });
  const userId = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString()).sub;
  const until = new Date(Date.now() + 365 * 24 * 60 * 60_000).toISOString();
  run(process.execPath, ['src/bootstrap/test-premium.ts', 'grant', userId, until], {
    cwd: BACKEND,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: cleanEnv({ NODE_ENV: 'development', DATABASE_URL: databaseUrl(DATABASE) }),
  });
}

// --- App --------------------------------------------------------------------------------------------------------

/**
 * iPhone com o iOS da mesma linha do Xcode, de preferência um que já esteja aberto. Com dois Xcodes instalados, o Expo
 * pegaria o último usado, que pode ser do outro, e o build não o aceitaria.
 */
function chooseIphone() {
  const line = read('xcodebuild', ['-version'])?.match(/Xcode (\d+)/)?.[1];
  const list = read('xcrun', ['simctl', 'list', 'devices', 'available', '-j']);
  if (!line || !list) return null;
  const iphones = Object.entries(JSON.parse(list).devices)
    .filter(([runtime]) => runtime.includes(`.iOS-${line}-`))
    .flatMap(([, devices]) => devices)
    .filter(({ name }) => name.startsWith('iPhone'));
  return (iphones.find(({ state }) => state === 'Booted') ?? iphones.at(-1))?.udid ?? null;
}

/** O que falta para compilar o app. Não impede o servidor de subir. */
function appProblems(platform) {
  if (platform === 'android') {
    if (!read('adb', ['version'])) return ['Falta o adb. Instale o Android Studio e ponha platform-tools no PATH.'];
    return read('adb', ['devices'])?.match(/\tdevice$/m) ? [] : ['Nenhum emulador aberto. Abra um no Android Studio (Device Manager) e rode de novo.'];
  }
  if (!isMac) return ['O simulador do iPhone só existe no macOS.'];
  const problems = [];
  const xcode = read('xcodebuild', ['-version'])?.match(/Xcode (\d+)\.(\d+)/);
  if (!xcode) {
    problems.push(
      existsSync('/Applications/Xcode.app')
        ? 'O Xcode está instalado, mas não selecionado: sudo xcode-select -s /Applications/Xcode.app && sudo xcodebuild -license accept'
        : 'Falta o Xcode 26.4, 26.5 ou 26.6. Baixe em https://developer.apple.com/download/all e abra uma vez, para ele terminar a instalação.',
    );
  } else {
    const version = Number(xcode[1]) * 100 + Number(xcode[2]);
    if (version < 2604) problems.push(`Atualize o Xcode: esta versão do app pede a 26.4, e a instalada é a ${xcode[1]}.${xcode[2]}.`);
    // O Expo 57 só abre no iOS 27 com o ciclo de vida por cenas, que o app ainda não liga.
    if (version >= 2700 && !readFileSync(path.join(ROOT, 'app.json'), 'utf8').includes('enableSceneSupport')) {
      problems.push(`O app ainda não abre com o Xcode ${xcode[1]}.${xcode[2]}. Use o 26.4, o 26.5 ou o 26.6, que podem ficar ao lado dele: DEVELOPER_DIR=/Applications/Xcode-26.app/Contents/Developer ${COMMAND}`);
    }
    if (!chooseIphone()) problems.push(`Falta um simulador de iPhone com o iOS ${xcode[1]}: xcodebuild -downloadPlatform iOS`);
  }
  if (!read('pod', ['--version'], { env: { ...process.env, LANG: 'en_US.UTF-8' } })) problems.push('Falta o CocoaPods: brew install cocoapods');
  return problems;
}

/** A pasta nativa é gerada uma vez e não acompanha o app.json: antiga, deixaria módulos novos de fora. */
function prepareNativeFolder(platform, rebuild) {
  const hash = createHash('sha256');
  const plugins = path.join(ROOT, 'infra', 'expo');
  const sources = ['app.json', 'package-lock.json', ...(existsSync(path.join(ROOT, 'app.config.js')) ? ['app.config.js'] : []), ...(existsSync(plugins) ? readdirSync(plugins).sort().map((file) => path.join('infra', 'expo', file)) : [])];
  for (const file of sources) hash.update(readFileSync(path.join(ROOT, file)));
  const version = hash.digest('hex');
  const exists = existsSync(path.join(ROOT, platform));
  const isCurrent = exists && readState().native?.[platform] === version;
  if (isCurrent && rebuild !== 'sempre') return;
  if (exists && !rebuild) {
    throw new Stop(
      `O servidor está no ar, mas a pasta ${platform}/ não corresponde a esta versão do app. Ela não vai para o Git e
   pode ser refeita. Se você não mexeu nela à mão, rode:
   ${COMMAND}${platform === 'android' ? ' --android' : ''} --refazer-nativo`,
    );
  }
  step(`Projeto nativo (${platform}/)`);
  // O prebuild troca dois atalhos do package.json: o arquivo volta ao que era, para não aparecer no Git.
  const manifest = path.join(ROOT, 'package.json');
  const original = readFileSync(manifest);
  try {
    const args = ['expo', 'prebuild', '--platform', platform, '--no-install', ...(exists ? ['--clean'] : [])];
    // A pasta não está no Git, então não há o que o aviso de alterações pendentes proteger.
    run('npx', args, { cwd: ROOT, env: { ...appEnv(), EXPO_NO_GIT_STATUS: '1' } });
  } finally {
    writeFileSync(manifest, original);
  }
  updateState((state) => (state.native = { ...state.native, [platform]: version }));
}

const appEnv = () => ({
  ...process.env,
  LANG: 'en_US.UTF-8',
  // Sem isso, o app procuraria o empacotador pelo endereço da rede, que muda com o Wi-Fi e a VPN.
  REACT_NATIVE_PACKAGER_HOSTNAME: '127.0.0.1',
  EXPO_PUBLIC_API_URL: API,
  EXPO_PUBLIC_DEV_LOGIN_URL: `${LOGIN}/e2e/token`,
  CONTENT_PACK_FILE: PACK,
});

async function openApp(platform, rebuildNative) {
  prepareNativeFolder(platform, rebuildNative);

  step('Empacotador do app');
  await stopProcess('empacotador');
  await requireFreePort('empacotador');
  const cli = path.join(ROOT, 'node_modules', 'expo', 'bin', 'cli');
  startProcess('empacotador', process.execPath, [cli, 'start', '--dev-client', '--port', String(PORTS.empacotador)], appEnv(), ROOT);
  await waitFor('empacotador', async () => (await (await fetch(`http://127.0.0.1:${PORTS.empacotador}/status`)).text()).includes('running'), 120);

  step('App no simulador (na primeira vez, o build leva de 10 a 30 minutos)');
  // Dentro do emulador, 127.0.0.1 é ele mesmo: as portas são ligadas às desta máquina.
  if (platform === 'android') {
    for (const port of [PORTS.api, PORTS.login, PORTS.armazenamento, PORTS.empacotador]) run('adb', ['reverse', `tcp:${port}`, `tcp:${port}`], { stdio: 'ignore' });
  }
  const device = platform === 'ios' ? ['--device', chooseIphone()] : [];
  const { status } = spawnSync('npx', ['expo', `run:${platform}`, '--no-bundler', ...device], { cwd: ROOT, env: appEnv(), stdio: 'inherit' });
  if (status !== 0) throw new Stop('APP NÃO ABRIU: o build falhou, e o motivo está nas linhas acima. O servidor continua no ar.');

  info('App instalado. Esperando a primeira tela.');
  // O build termina antes de o app pedir o código: só o pedido prova que ele abriu.
  await waitFor('empacotador', logHas('empacotador', 'Bundled'), 180).catch(() => {
    throw new Stop(
      `APP NÃO ABRIU: ele foi instalado, mas não carregou. No simulador, toque no ícone do aprovaAi; se aparecer uma pergunta, toque em Abrir.
   Fim do registro do empacotador (${path.join(LOGS, 'empacotador.log')}):\n\n${lastLines('empacotador')}`,
    );
  });
  console.log(`
APP ABERTO no simulador. Toque em "Entrar como aluno de teste".
   Mudou o código do app? Ele recarrega sozinho. Os registros ficam em ${LOGS}`);
}

// --- Comandos ---------------------------------------------------------------------------------------------------

async function up({ acervo, platform, rebuildNative, onlyServer }) {
  mkdirSync(LOGS, { recursive: true });
  const service = requireServices();
  await prepareCollection(acervo);
  installPackages(BACKEND, 'do servidor');
  // A mesma opção do ci.yml: o package-lock.json do app é gerado com ela.
  installPackages(ROOT, 'do app', ['--legacy-peer-deps']);

  step(`Banco e fila (${service.name})`);
  await service.start();
  updateState((state) => (state.service = service.id));
  for (const name of SERVER) await stopProcess(name);
  prepareDatabase(service);
  step('Servidor');
  await startServer();
  await prepareTestAccount();
  run(process.execPath, ['infra/pacote/preparar.mjs'], { cwd: ROOT, env: cleanEnv({ CONTENT_PACK_FILE: PACK }) });
  console.log(`
SERVIDOR NO AR em ${API}
   Conta de teste: ${TEST_ACCOUNT}, com Premium. As notas da redação são inventadas: não há IA de verdade aqui.
   Relatos enviados pelo app:  ${COMMAND} relatos
   Parar tudo:                 ${COMMAND} parar`);
  if (onlyServer) return;

  const problems = appProblems(platform);
  if (problems.length > 0) throw new Stop(`O servidor está no ar, mas falta isto para abrir o app:\n   - ${problems.join('\n   - ')}\n   Depois, rode o mesmo comando de novo.`);
  await openApp(platform, rebuildNative);
}

function check({ acervo, platform }) {
  const service = services();
  const problems = [];
  if (service) info(`ok     Banco e fila: ${service.name}`);
  else problems.push('Banco e fila: abra o Docker Desktop, ou brew install postgresql@18 redis');
  info(`ok     Node ${process.versions.node}`);
  try {
    if (existsSync(PACK) && hasImages()) info('ok     Acervo do Enem já preparado');
    else info(`ok     Acervo do Enem em ${collectionFolder(acervo)}`);
  } catch (error) {
    problems.push(error.message);
  }
  problems.push(...appProblems(platform));
  for (const problem of problems) info(`FALTA  ${problem}`);
  if (problems.length > 0) process.exitCode = 1;
  else info(`Tudo pronto: rode ${COMMAND}`);
}

async function status() {
  for (const name of [...SERVER, 'empacotador']) info(`${isAlive(name) ? 'no ar  ' : 'parado '} ${name}`);
  const ready = await fetch(`${API}/readyz`).then((r) => r.ok, () => false);
  info(ready ? `API respondendo em ${API}` : 'API sem resposta');
  info(`Registros em ${LOGS}`);
}

async function down() {
  for (const name of [...SERVER, 'empacotador']) await stopProcess(name);
  await services()?.stop();
  info('Tudo parado. Os dados continuam guardados para a próxima vez.');
}

async function erase() {
  mkdirSync(LOGS, { recursive: true });
  for (const name of [...SERVER, 'empacotador']) await stopProcess(name);
  const service = requireServices();
  await service.erase();
  if (service.id !== 'docker') await service.stop();
  // Sobra só a versão da pasta nativa, que não é apagada aqui.
  writeFileSync(STATE, JSON.stringify({ processes: {}, native: readState().native }, null, 2), { mode: 0o600 });
  info('Contas, respostas e redações de teste apagadas. As questões do Enem ficaram guardadas, para não baixar de novo.');
  info(`Para apagar também elas, jogue fora a pasta ${LOCAL}`);
}

async function reports(args) {
  if (!(await portInUse(PORTS.postgres))) throw new Stop(`O servidor está parado. Suba com ${COMMAND} servidor e tente de novo.`);
  run(process.execPath, ['src/bootstrap/feedback.ts', ...args, '--database', DATABASE], {
    cwd: BACKEND,
    env: cleanEnv({ NODE_ENV: 'development', DATABASE_URL: databaseUrl(DATABASE) }),
  });
}

const HELP = `App completo nesta máquina, sem conta externa.

   ${COMMAND}                 sobe tudo e abre o app no simulador do iPhone
   ${COMMAND} --android       o mesmo, no emulador do Android já aberto
   ${COMMAND} conferir        diz o que falta instalar, sem mudar nada
   ${COMMAND} servidor        sobe só o servidor
   ${COMMAND} situacao        mostra o que está no ar
   ${COMMAND} relatos         mostra os problemas relatados pelo app
   ${COMMAND} parar           para tudo e guarda os dados
   ${COMMAND} limpar          para tudo e apaga as contas e respostas de teste

   --acervo /caminho    pasta com os três arquivos do Enem (padrão: Downloads)
   --refazer-nativo     gera de novo a pasta ios/ ou android/ antes de abrir o app
   --refazer-nativo-se-mudou   o mesmo, só quando ela não corresponde a esta versão do app`;

async function main(argv) {
  const args = [...argv];
  const take = (flag, withValue) => {
    const at = args.indexOf(flag);
    if (at < 0) return undefined;
    const [, value] = args.splice(at, withValue ? 2 : 1);
    if (withValue && !value) throw new Stop(`${flag} precisa de um valor`);
    return withValue ? value : true;
  };
  const command = args[0]?.startsWith('--') || args.length === 0 ? 'subir' : args.shift();
  if (command === 'relatos') return reports(args);

  const options = {
    acervo: take('--acervo', true),
    platform: take('--android') ? 'android' : 'ios',
    rebuildNative: take('--refazer-nativo') ? 'sempre' : take('--refazer-nativo-se-mudou') && 'se-mudou',
  };
  if (args.length > 0) throw new Stop(`Não entendi "${args.join(' ')}".\n\n${HELP}`);
  switch (command) {
    case 'subir':
      return up(options);
    case 'servidor':
      return up({ ...options, onlyServer: true });
    case 'conferir':
      return check(options);
    case 'situacao':
      return status();
    case 'parar':
      return down();
    case 'limpar':
      return erase();
    case 'ajuda':
      return console.log(HELP);
    default:
      throw new Stop(`Não conheço o comando "${command}".\n\n${HELP}`);
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(`\n${error instanceof Stop ? error.message : error.stack}`);
  process.exit(1);
});
