// Primeiro login do aluno de teste, para ele existir no banco antes de receber o Premium. Imprime o userId.
import { Buffer } from 'node:buffer';

const [sub] = process.argv.slice(2);
const { idToken } = await (await fetch(`https://www.googleapis.com/e2e/token?provider=google&sub=${sub}`)).json();
const response = await fetch('https://api.e2e.internal/v1/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ provider: 'google', idToken }),
});
if (!response.ok) throw new Error(`login ${response.status}: ${await response.text()}`);
const { accessToken } = await response.json();
console.log(JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString()).sub);
