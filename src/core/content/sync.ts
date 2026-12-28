// Correções e retiradas chegam sem versão nova do app: ao abrir e quando a conexão volta (§3.1).
import { onlineManager } from '@tanstack/react-query';

import type { ContentChangesView } from '@contracts/queries/get-content-changes.query';

import { apiGet } from '../api/http';
import { library } from './instance';
import { CONTENT_SCHEMA_VERSION, type ContentLibrary } from './library';

export const SYNC_INTERVAL_MS = 60 * 60_000;

type Read = (path: string) => Promise<ContentChangesView>;

/** Baixa e aplica o que mudou desde a revisão local. Devolve se o acervo mudou. */
export async function syncContent(target: ContentLibrary, read: Read): Promise<boolean> {
  const since = await target.revision();
  let after: string | null = null;
  let revision = since;
  do {
    const path: string = `/v1/content/changes?since=${since}&schema=${CONTENT_SCHEMA_VERSION}${
      after ? `&after=${encodeURIComponent(after)}` : ''
    }`;
    const changes: ContentChangesView = await read(path);
    // Um formato que o app não conhece é ignorado, e o acervo atual continua valendo.
    if (changes.schemaVersion !== CONTENT_SCHEMA_VERSION) return false;
    await target.apply(changes, after === null);
    after = changes.nextAfter;
    revision = changes.revision;
  } while (after !== null);
  return revision !== since;
}

/**
 * Sincroniza agora e a cada volta da conexão, no máximo uma vez por hora. Uma falha fica para a
 * próxima oportunidade. Devolve como parar.
 */
export function startContentSync(onChange: () => void, target: ContentLibrary = library): () => void {
  let running = false;

  async function run() {
    if (running || !onlineManager.isOnline()) return;
    running = true;
    try {
      const last = await target.lastSyncAt();
      if (Date.now() - last < SYNC_INTERVAL_MS) return;
      const changed = await syncContent(target, (path) => apiGet<ContentChangesView>(path));
      await target.setLastSyncAt(Date.now());
      if (changed) onChange();
    } catch {
      // Sem o servidor, o acervo local continua valendo.
    } finally {
      running = false;
    }
  }

  void run();
  return onlineManager.subscribe(() => void run());
}
