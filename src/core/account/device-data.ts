import { forgetGoogleAccount } from '@/core/api/provider-sign-in';
import { discardAllCommands } from '@/core/outbox/instance';
import { deleteAllPhotos } from '@/core/storage/essay-photos';

/** Apaga o que a conta excluída deixou no aparelho; a falha de um passo não impede o outro. */
export async function wipeDeviceData(userId: string): Promise<void> {
  await discardAllCommands(userId).catch(() => undefined);
  deleteAllPhotos(userId);
  await forgetGoogleAccount().catch(() => undefined);
}
