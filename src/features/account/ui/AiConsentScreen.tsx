import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Spacing } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { essayConsentKey, revokeEssayConsent, useEssayConsent, type EssayConsent } from '@/core/consent/essay-ai';
import { formatDayMonth } from '@/hooks/format-day-month';
import { useIsOnline } from '@/hooks/use-is-online';

export function AiConsentScreen({ onClose }: { onClose: () => void }) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Consent userId={session.userId} onClose={onClose} />;
}

type Outcome = 'received' | 'queued' | 'failed' | null;

function Consent({ userId, onClose }: { userId: string; onClose: () => void }) {
  const consent = useEssayConsent(userId);
  const queryClient = useQueryClient();
  const online = useIsOnline();
  const [revoking, setRevoking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const header = <ScreenHeader title="Uso de IA na redação" onBack={onClose} />;

  if (!online) {
    return (
      <Screen header={header}>
        <OfflineNotice message="A autorização de uso de IA aparece com internet." />
      </Screen>
    );
  }

  if (consent.isPending) {
    return (
      <Screen header={header}>
        <ActivityIndicator accessibilityLabel="Verificando sua autorização" />
      </Screen>
    );
  }

  if (consent.isError) {
    return (
      <Screen header={header}>
        <Banner tone="error" announce message="Não foi possível verificar sua autorização. Verifique a conexão e tente de novo.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void consent.refetch()} />
        </Banner>
      </Screen>
    );
  }

  const { granted, grantedAt, requiredVersion } = consent.data;

  async function revoke() {
    setRevoking(true);
    setOutcome(null);
    const delivery = await revokeEssayConsent(userId, requiredVersion).catch(() => 'failed' as const);
    setRevoking(false);
    setOutcome(delivery);
    if (delivery !== 'failed') {
      queryClient.setQueryData<EssayConsent>(essayConsentKey(userId), { requiredVersion, granted: false, grantedAt: null });
    }
  }

  function confirmRevoke() {
    Alert.alert(
      'Revogar a autorização?',
      'Novas redações ficam bloqueadas até um novo aceite. As que aguardam correção são interrompidas, e os envios que ainda estão neste aparelho são descartados, com as fotos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Revogar', style: 'destructive', onPress: () => void revoke() },
      ],
    );
  }

  return (
    <Screen
      header={header}
      footer={
        granted ? (
          <Button label="Revogar autorização" variant="outline" loading={revoking} onPress={confirmRevoke} />
        ) : undefined
      }
    >
      <Card style={styles.card}>
        <AppText variant="bodyStrong">
          {granted ? (grantedAt ? `Autorizado em ${formatDayMonth(grantedAt)}` : 'Autorizado') : 'Não autorizado'}
        </AppText>
        <AppText tone="muted">
          Com a autorização, as fotos da folha vão para um provedor de inteligência artificial, fora do Brasil, para serem
          transcritas e corrigidas.
        </AppText>
      </Card>

      {outcome === 'failed' ? (
        <Banner tone="error" announce message="Não foi possível revogar a autorização. Tente de novo." />
      ) : null}
      {outcome === 'queued' ? (
        <Banner
          tone="warning"
          announce
          message="A revogação está guardada neste aparelho e será registrada quando houver conexão. Até lá, nenhuma nova redação é enviada daqui."
        />
      ) : null}
      {outcome === 'received' ? <Banner tone="success" announce message="Autorização revogada." /> : null}

      <AppText>
        {granted
          ? 'Se você revogar, novas redações ficam bloqueadas até um novo aceite, e as que aguardam correção são interrompidas sem gastar sua cota. Os envios que ainda estão neste aparelho são descartados, com as fotos.'
          : 'Novas redações ficam bloqueadas até o aceite, que é pedido antes da foto da próxima redação.'}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
});
