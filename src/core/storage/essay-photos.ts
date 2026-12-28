import { Directory, File, Paths } from 'expo-file-system';

/** Pasta em que o `expo-camera` grava as capturas, no cache do app. */
const CAMERA_FOLDER = 'Camera';

const userFolder = (userId: string) => new Directory(Paths.document, 'essay-photos', userId);

/**
 * Copia as fotos para fora do cache, que o sistema pode esvaziar antes do envio, e devolve os novos
 * endereços na ordem das páginas. Se uma cópia falhar, não sobra nenhuma.
 */
export async function keepPhotos(userId: string, commandId: string, uris: string[]): Promise<string[]> {
  const folder = new Directory(userFolder(userId), commandId);
  folder.create({ intermediates: true, idempotent: true });
  try {
    const kept: string[] = [];
    for (const [index, uri] of uris.entries()) {
      const copy = new File(folder, `pagina-${index + 1}.jpg`);
      await new File(uri).copy(copy);
      kept.push(copy.uri);
    }
    return kept;
  } catch (error) {
    folder.delete();
    throw error;
  }
}

function remove(entry: () => File | Directory) {
  try {
    const found = entry();
    if (found.exists) found.delete();
  } catch {
    // A limpeza não pode interromper o envio, a saída nem a exclusão.
  }
}

/** Apaga as fotos que ainda existem. */
export function deletePhotos(uris: string[]): void {
  uris.forEach((uri) => remove(() => new File(uri)));
}

/** Exclusão da conta: apaga o que foi guardado do aluno e o que a câmera deixou no cache. */
export function deleteAllPhotos(userId: string): void {
  remove(() => userFolder(userId));
  remove(() => new Directory(Paths.cache, CAMERA_FOLDER));
}
