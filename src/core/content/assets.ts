// Imagens de questões e temas. Ficam em `core` porque o treino e o simulado as mostram, e um contexto
// não importa outro.
import { useQueries } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';

import { ApiRequestError } from '../api/errors';
import { apiGetBytes } from '../api/http';

/** `cache`: o sistema pode apagar. `exam`: fica até o simulado terminar, para funcionar sem conexão. */
export type AssetKeep = 'cache' | 'exam';

const folderOf = (keep: AssetKeep) => new Directory(keep === 'exam' ? Paths.document : Paths.cache, 'content-assets');

const PARALLEL_DOWNLOADS = 3;
const ATTEMPTS = 4;

/**
 * Baixa uma vez e guarda pelo `assetId`, que é o hash do arquivo e nunca muda de conteúdo. `null` é
 * o `404`: a imagem não existe ou a prova foi retirada, e a tela mostra a descrição.
 */
export async function fetchAsset(assetId: string, keep: AssetKeep): Promise<string | null> {
  const folder = folderOf(keep);
  const file = new File(folder, assetId);
  if (file.exists) return file.uri;
  let bytes: Uint8Array;
  try {
    bytes = await apiGetBytes(`/v1/content-assets/${assetId}`);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
  folder.create({ intermediates: true, idempotent: true });
  file.create({ overwrite: true });
  file.write(bytes);
  return file.uri;
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Repete o que pode dar certo depois (rede, limite de requisições, armazenamento fora do ar). */
async function insist(assetId: string, keep: AssetKeep) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetchAsset(assetId, keep);
    } catch (error) {
      if (attempt === ATTEMPTS || !(error instanceof ApiRequestError && error.retryable)) throw error;
      await pause(error.retryAfterMs ?? attempt * 1000);
    }
  }
}

/** Baixa o que falta, poucas de cada vez; falha se alguma não puder ser baixada. */
export async function downloadAssets(assetIds: string[], keep: AssetKeep, onProgress: (done: number, total: number) => void) {
  const pending = [...new Set(assetIds)];
  const total = pending.length;
  let done = 0;
  const worker = async () => {
    for (let id = pending.shift(); id !== undefined; id = pending.shift()) {
      await insist(id, keep);
      done += 1;
      onProgress(done, total);
    }
  };
  onProgress(0, total);
  await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, worker));
}

export function clearExamAssets(): void {
  try {
    const folder = folderOf('exam');
    if (folder.exists) folder.delete();
  } catch {
    // Sobra só imagem de prova já publicada; a próxima limpeza tenta de novo.
  }
}

/** Endereço local de cada imagem: `undefined` enquanto baixa, `null` quando não há o que mostrar. */
export function useContentAssets(assetIds: string[], keep: AssetKeep): Record<string, string | null | undefined> {
  // A mesma imagem pode aparecer duas vezes, e cada uma precisa de uma consulta só.
  const unique = [...new Set(assetIds)];
  const results = useQueries({
    queries: unique.map((assetId) => ({
      queryKey: ['content-asset', keep, assetId],
      queryFn: () => fetchAsset(assetId, keep),
      // O arquivo pode ser apagado (fim do simulado, limpeza do sistema): cada montagem confere.
      gcTime: 0,
      retry: false,
      // O arquivo já baixado tem de aparecer sem conexão.
      networkMode: 'always' as const,
    })),
  });
  return Object.fromEntries(unique.map((id, index) => [id, results[index].isError ? null : results[index].data]));
}
