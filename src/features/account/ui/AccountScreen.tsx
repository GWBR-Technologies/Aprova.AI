import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import type { ExamId } from '@contracts/queries/get-study-profile.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { DeveloperCredit } from '@/components/Brand';
import { Button } from '@/components/Button';
import { ListRow } from '@/components/ListRow';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Settings } from '@/components/icons';
import { feedbackHref } from '@/constants/feedback';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { session } from '@/core/api/http';
import { useEssayConsent } from '@/core/consent/essay-ai';
import { registeredPushToken } from '@/core/events/push-registration';
import { useSessionState } from '@/core/api/use-session';
import { countPendingCommands, discardAllCommands } from '@/core/outbox/instance';
import { useStudyProfile } from '@/core/study/profile';
import { useIsOnline } from '@/hooks/use-is-online';

import { PlanCard } from './PlanCard';

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <AppText variant="tag" tone="muted">
        {title}
      </AppText>
      <View style={styles.box}>{children}</View>
    </View>
  );
}

const examNames: Record<ExamId, string> = { enem: 'Enem', fuvest: 'Fuvest', unicamp: 'Unicamp', outros: 'Outro' };

/** As linhas mostram o que está no perfil; sem resposta do servidor ou do aluno, ficam sem valor. */
function StudyGroup({ userId }: { userId: string }) {
  const router = useRouter();
  const profile = useStudyProfile(userId);
  const exam = profile.data?.targetExam;
  const goal = exam && exam !== 'outros' ? profile.data?.scoreGoals[exam] : null;

  return (
    <Group title="ESTUDO">
      <ListRow label="Métodos de foco" onPress={() => router.push('/metodos-estudo')} />
      <ListRow label="Vestibular principal" value={exam ? examNames[exam] : undefined} onPress={() => router.push('/onboarding')} />
      <ListRow label="Objetivo de nota" value={goal == null ? undefined : `${goal} pontos`} onPress={() => router.push('/objetivo-nota')} />
      <ListRow label="Cronograma de estudo" onPress={() => router.push('/cronograma')} />
      <ListRow label="Lembretes e avisos" onPress={() => router.push('/avisos')} last />
    </Group>
  );
}

/** A linha mostra a situação que o servidor informou; sem resposta, fica sem valor. */
function AccountGroup({ userId }: { userId: string }) {
  const router = useRouter();
  const consent = useEssayConsent(userId);

  return (
    <Group title="CONTA">
      <ListRow
        label="Uso de IA na redação"
        value={consent.data ? (consent.data.granted ? 'Autorizado' : 'Não autorizado') : undefined}
        onPress={() => router.push('/uso-de-ia')}
      />
      <ListRow label="Excluir minha conta" tone="danger" onPress={() => router.push('/excluir-conta')} last />
    </Group>
  );
}

/** `preview` abre a tela de planos, que só existe em desenvolvimento enquanto não houver compra. */
export function AccountScreen({ preview = false }: { preview?: boolean }) {
  const router = useRouter();
  const state = useSessionState();
  const online = useIsOnline();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finishSignOut(userId: string, discardPending: boolean) {
    setSigningOut(true);
    setError(null);
    try {
      if (discardPending) await discardAllCommands(userId);
      await session.signOut(registeredPushToken());
    } catch {
      setError('Não foi possível sair agora. Tente de novo.');
      setSigningOut(false);
    }
  }

  async function handleSignOut() {
    if (state.status !== 'signedIn') return;
    const { userId } = state;
    const pending = await countPendingCommands(userId);
    if (pending === 0) {
      await finishSignOut(userId, false);
      return;
    }
    // Sair descarta o que ainda não chegou ao servidor; o aluno decide antes (§6.3 do guia).
    Alert.alert(
      'Há envios pendentes',
      `Você tem ${pending} ${pending === 1 ? 'envio pendente' : 'envios pendentes'} neste aparelho. Se sair agora, ${pending === 1 ? 'ele será descartado' : 'eles serão descartados'}.`,
      [
        { text: 'Continuar logado', style: 'cancel' },
        { text: 'Sair e descartar', style: 'destructive', onPress: () => void finishSignOut(userId, true) },
      ],
    );
  }

  return (
    <Screen header={<ScreenHeader title="Configurações" icon={Settings} leading="none" />}>
      {state.status === 'signedIn' && online ? (
        <PlanCard userId={state.userId} onSeePlans={preview ? () => router.push('/paywall') : undefined} />
      ) : null}

      {state.status === 'signedIn' ? <StudyGroup userId={state.userId} /> : null}
      {state.status === 'signedIn' ? (
        <Group title="AJUDA">
          <ListRow label="Enviar feedback" onPress={() => router.push(feedbackHref('settings'))} last />
        </Group>
      ) : null}

      {error ? <Banner tone="error" announce message={error} /> : null}
      <Button label="Sair da conta" variant="outline" loading={signingOut} onPress={() => void handleSignOut()} />
      {!online ? <OfflineNotice message="Plano, uso de IA e exclusão da conta precisam de internet." /> : null}
      {state.status === 'signedIn' && online ? <AccountGroup userId={state.userId} /> : null}
      {/* Termos e política de privacidade dependem do texto do produto e do jurídico. */}
      <DeveloperCredit />
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  box: { borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border },
});
