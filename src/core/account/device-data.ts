import { forgetGoogleAccount } from '@/core/api/provider-sign-in';
import { disconnectStore } from '@/core/billing/store';
import { clearExamAssets } from '@/core/content/assets';
import { discardAllCommands } from '@/core/outbox/instance';
import { cancelLocalNotifications } from '@/core/reminders/notifications';
import { saveTimerAlertEnabled } from '@/core/reminders/timer-alert';
import { clearViewCopies } from '@/core/storage/view-copy';
import { forgetOnboardingOffer } from '@/core/storage/first-access';
import { deleteAllPhotos } from '@/core/storage/essay-photos';
import { clearAttempt } from '@/core/storage/mock-attempt';

/** Apaga o que a conta excluída deixou no aparelho; a falha de um passo não impede o outro. */
export async function wipeDeviceData(userId: string): Promise<void> {
  await discardAllCommands(userId).catch(() => undefined);
  deleteAllPhotos(userId);
  clearAttempt(userId);
  clearExamAssets();
  clearViewCopies(userId);
  await cancelLocalNotifications().catch(() => undefined);
  await saveTimerAlertEnabled(userId, false).catch(() => undefined);
  await forgetOnboardingOffer(userId).catch(() => undefined);
  await forgetGoogleAccount().catch(() => undefined);
  await disconnectStore().catch(() => undefined);
}
