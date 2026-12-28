import { intEnv } from '../../src/bootstrap/env.ts';
import { startFakeAi } from './server.ts';

// IA simulada para desenvolvimento e testes (§17.1 do guia de back-end): npm run ai:fake
const ai = await startFakeAi({
  port: intEnv('FAKE_AI_PORT', 4010),
  onCall: (step, outcome) => console.log(`${step}: ${outcome}`),
});
console.log(`IA simulada em ${ai.baseURL}. As transcrições e as notas são inventadas.`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void ai.close());
