import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DEV_ONLY_ROUTES, SIGNED_IN_ROUTES, SIGNED_OUT_ROUTES } from './routes';

const APP_DIR = join(__dirname, '..', 'app');

// `(tabs)` tem layout próprio e entra na pilha raiz como uma rota só.
function routeFiles(dir = APP_DIR, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${prefix}${entry.name}`;
    if (entry.name === '(tabs)') return ['(tabs)'];
    if (entry.isDirectory()) return routeFiles(join(dir, entry.name), `${path}/`);
    if (entry.name === '_layout.tsx') return [];
    return [path.replace(/\.tsx$/, '')];
  });
}

describe('registro de rotas', () => {
  const registered: string[] = [...SIGNED_IN_ROUTES, ...DEV_ONLY_ROUTES, ...SIGNED_OUT_ROUTES];

  it('cobre todos os arquivos de src/app, sem sobras nem repetições', () => {
    expect([...registered].sort()).toEqual(routeFiles().sort());
  });

  it('não repete uma rota em dois grupos de proteção', () => {
    expect(new Set(registered).size).toBe(registered.length);
  });
});
