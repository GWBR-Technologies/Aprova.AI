import type { ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { formatDayMonth } from '@/hooks/format-day-month';

import type { EssayQuotaModel } from '../queries/essay.mapper';
import { useEssayAccess } from '../queries/use-essay-quota.query';
import { PremiumGate } from './PremiumGate';

export const exhaustedMessage = (quota: EssayQuotaModel) =>
  `Você usou as ${quota.limit} correções deste mês. Renova em ${formatDayMonth(quota.resetsAt)}.`;

export const quotaMessage = (quota: EssayQuotaModel) =>
  quota.remaining === 0
    ? exhaustedMessage(quota)
    : `Restam ${quota.remaining} de ${quota.limit} correções neste mês. Renova em ${formatDayMonth(quota.resetsAt)}.`;

/** Plano e cota antes de começar uma redação; só o Premium passa. */
export function AccessGate({
  userId,
  header,
  children,
}: {
  userId: string;
  header: ReactNode;
  children: (quota: EssayQuotaModel) => ReactNode;
}) {
  const access = useEssayAccess(userId);

  if (access.isPending) {
    return (
      <Screen header={header}>
        <ActivityIndicator accessibilityLabel="Carregando seu plano" />
        <AppText tone="muted">Carregando seu plano…</AppText>
      </Screen>
    );
  }

  if (access.isError) {
    return (
      <Screen header={header}>
        <Banner tone="error" announce message="Não foi possível carregar seu plano. Verifique a conexão e tente de novo.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void access.refetch()} />
        </Banner>
      </Screen>
    );
  }

  if (access.data.kind === 'locked') {
    return (
      <Screen header={header}>
        <PremiumGate />
      </Screen>
    );
  }

  return children(access.data.quota);
}
