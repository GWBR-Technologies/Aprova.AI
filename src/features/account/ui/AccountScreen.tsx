import { useRouter } from 'expo-router';
import { Settings } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { DeveloperCredit } from '@/components/Brand';
import { Button } from '@/components/Button';
import { ListRow } from '@/components/ListRow';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { session } from '@/core/api/http';
import { useSessionState } from '@/core/api/use-session';
import { countPendingCommands, discardAllCommands } from '@/core/outbox/instance';
import { usuario } from '@/mocks/usuario';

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

/** `preview` acrescenta as entradas das telas que ainda só têm dados de exemplo. */
export function AccountScreen({ preview = false }: { preview?: boolean }) {
  const router = useRouter();
  const state = useSessionState();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finishSignOut(userId: string, discardPending: boolean) {
    setSigningOut(true);
    setError(null);
    try {
      if (discardPending) await discardAllCommands(userId);
      await session.signOut();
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
      {state.status === 'signedIn' ? (
        <PlanCard userId={state.userId} onSeePlans={preview ? () => router.push('/paywall') : undefined} />
      ) : null}

      <Group title="ESTUDO">
        <ListRow label="Métodos de foco" onPress={() => router.push('/metodos-estudo')} last={!preview} />
        {preview ? (
          <>
            <ListRow label="Vestibular principal" value={usuario.vestibularPrincipal} onPress={() => router.push('/onboarding')} />
            <ListRow label="Objetivo de nota" value={`${usuario.objetivoNota} pontos`} onPress={() => router.push('/objetivo-nota')} />
            <ListRow label="Cronograma de estudo" onPress={() => router.push('/cronograma')} />
            <ListRow label="Conquistas" onPress={() => router.push('/conquistas')} last />
          </>
        ) : null}
      </Group>

      {error ? <Banner tone="error" announce message={error} /> : null}
      <Button label="Sair da conta" variant="outline" loading={signingOut} onPress={() => void handleSignOut()} />
      {/* Exclusão de conta, termos e privacidade dependem da decisão de LGPD, ainda em aberto (§9.4). */}
      <DeveloperCredit />
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  box: { borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Colors.border },
});
