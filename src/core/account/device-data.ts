import { forgetGoogleAccount } from '@/core/api/provider-sign-in';
import { clearExamAssets } from '@/core/content/assets';
import { discardAllCommands } from '@/core/outbox/instance';
import { deleteAllPhotos } from '@/core/storage/essay-photos';
import { clearAttempt } from '@/core/storage/mock-attempt';

/** Apaga o que a conta excluída deixou no aparelho; a falha de um passo não impede o outro. */
export async function wipeDeviceData(userId: string): Promise<void> {
  await discardAllCommands(userId).catch(() => undefined);
  deleteAllPhotos(userId);
  clearAttempt(userId);
  clearExamAssets();
  await forgetGoogleAccount().catch(() => undefined);
}
