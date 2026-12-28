// Cópia, no aparelho, da última resposta do servidor para o que funciona sem conexão.
import { Directory, File, Paths } from 'expo-file-system';

import { isUnreachable } from '../api/errors';

/** Lê mesmo sem conexão, para a cópia aparecer, e busca de novo quando ela volta. */
export const deviceCopyOptions = { networkMode: 'always', refetchOnReconnect: 'always' } as const;

const folderOf = (userId: string) => new Directory(Paths.document, 'view-copy', userId);

export function saveViewCopy(userId: string, name: string, view: unknown): void {
  try {
    const folder = folderOf(userId);
    folder.create({ intermediates: true, idempotent: true });
    const file = new File(folder, `${name}.json`);
    file.create({ overwrite: true });
    file.write(JSON.stringify(view));
  } catch {
    // Sem a cópia, a tela só funciona com conexão.
  }
}

export async function readViewCopy<T>(userId: string, name: string): Promise<T | null> {
  try {
    const file = new File(folderOf(userId), `${name}.json`);
    return file.exists ? (JSON.parse(await file.text()) as T) : null;
  } catch {
    return null;
  }
}

/** Lê do servidor e guarda a cópia. Sem alcançar o servidor, devolve a cópia, se houver. */
export async function fetchWithCopy<T>(userId: string, name: string, read: () => Promise<T>): Promise<T> {
  try {
    const view = await read();
    saveViewCopy(userId, name, view);
    return view;
  } catch (error) {
    const copy = isUnreachable(error) ? await readViewCopy<T>(userId, name) : null;
    if (copy === null) throw error;
    return copy;
  }
}

export function clearViewCopies(userId: string): void {
  try {
    const folder = folderOf(userId);
    if (folder.exists) folder.delete();
  } catch {
    // A próxima leitura com conexão sobrescreve a cópia.
  }
}
