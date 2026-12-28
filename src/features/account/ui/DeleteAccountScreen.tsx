import { useRef, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Toggle } from '@/components/Toggle';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { ApiRequestError } from '@/core/api/errors';
import { session } from '@/core/api/http';
import { useSessionState } from '@/core/api/use-session';
import { openSubscriptionManagement } from '@/core/billing/subscription';
import { useIsOnline } from '@/hooks/use-is-online';

import { prepareAccountDeletion, requestAccountDeletion, type DeletionRequest } from '../commands/request-account-deletion.command';
import { usePlan } from '../queries/use-plan.query';
import { describeSubscription } from './subscription-text';

const UNDERSTOOD = 'Entendi que não é possível desfazer';
const APPLE_HELP = 'https://support.apple.com/pt-br/102571';
const APPLE_ACCESS = 'O acesso deste app à sua conta Apple pode continuar lá. Retire-o nos ajustes da conta Apple.';

// O que a exclusão apaga e o que ainda fica por um tempo, como aprovado em 27/12/2026.
const LOST = [
  'Suas redações, com as transcrições e as notas',
  'Seu perfil de estudo, suas metas e seu cronograma',
  'Seu histórico de foco, questões e simulados',
  'Tudo o que ainda está só neste aparelho, esperando envio',
  'O acesso a esta conta: entrar de novo cria uma conta nova, sem histórico',
];

const openAppleHelp = () => void Linking.openURL(APPLE_HELP);

/** O alerta continua na tela depois que a sessão termina e o app volta à entrada. */
function announceDeletion(usesApple: boolean) {
  const done = 'Sua conta está sendo excluída e você saiu dela neste aparelho.';
  Alert.alert(
    'Pedido de exclusão recebido',
    usesApple ? `${done} ${APPLE_ACCESS}` : done,
    usesApple
      ? [
          { text: 'Fechar', style: 'cancel' },
          { text: 'Ver instruções', onPress: openAppleHelp },
        ]
      : [{ text: 'OK' }],
  );
}

function failureMessage(failure: unknown): string {
  if (!(failure instanceof ApiRequestError)) return 'Não foi possível pedir a exclusão agora. Tente de novo.';
  return failure.retryable
    ? 'Não foi possível confirmar se o pedido chegou. Verifique a conexão e tente de novo: repetir é seguro.'
    : 'O servidor não aceitou o pedido. Sua conta continua como estava.';
}

export function DeleteAccountScreen({ onClose }: { onClose: () => void }) {
  const state = useSessionState();
  if (state.status !== 'signedIn') return null;
  return <Confirmation userId={state.userId} onClose={onClose} />;
}

function Confirmation({ userId, onClose }: { userId: string; onClose: () => void }) {
  const online = useIsOnline();
  const plan = usePlan(userId);
  const subscription = plan.data?.subscription ?? null;
  const [understood, setUnderstood] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Guardado para o reenvio levar o mesmo identificador quando a resposta não chega.
  const request = useRef<DeletionRequest | null>(null);
  const usesApple = session.getProvider() === 'apple';

  async function confirm() {
    setSending(true);
    setError(null);
    try {
      request.current ??= await prepareAccountDeletion();
      if (request.current) {
        await requestAccountDeletion(request.current);
        announceDeletion(usesApple);
      }
    } catch (failure) {
      // Recusa definitiva: o próximo toque monta um pedido novo.
      if (failure instanceof ApiRequestError && !failure.retryable) request.current = null;
      setError(failureMessage(failure));
    }
    setSending(false);
  }

  return (
    <Screen
      header={<ScreenHeader title="Excluir conta" onBack={onClose} />}
      footer={
        <View style={styles.actions}>
          {/* Junto dos botões, para o aviso aparecer onde o aluno acabou de tocar. */}
          {error ? <Banner tone="error" announce message={error} /> : null}
          <Button label="Manter minha conta" disabled={sending} onPress={onClose} />
          <Button
            label="Excluir minha conta"
            variant="outline"
            loading={sending}
            disabled={!online || !understood}
            disabledReason={online ? 'Confirme que entendeu para continuar.' : 'A exclusão precisa de conexão com a internet.'}
            onPress={() => void confirm()}
          />
        </View>
      }
    >
      <Banner tone="warning" message="A exclusão não pode ser desfeita." />

      <AppText variant="subsection">O que você perde</AppText>
      <Card style={styles.list}>
        {LOST.map((item) => (
          <AppText key={item}>• {item}</AppText>
        ))}
      </Card>

      <AppText variant="subsection">Assinatura</AppText>
      <AppText>
        {subscription ? `${describeSubscription(subscription)} ` : 'Se você tiver uma assinatura, '}
        {subscription ? 'Excluir a conta não a cancela: ' : ''}a cobrança continua até você cancelá-la na loja de aplicativos.
      </AppText>
      {online && (subscription || plan.isError) ? (
        <Button
          label="Gerenciar assinatura"
          variant="outline"
          onPress={() => void openSubscriptionManagement(subscription?.store)}
        />
      ) : null}

      <AppText variant="subsection">O que fica por um tempo</AppText>
      <AppText>
        Cópias de segurança cifradas ainda guardam os dados até expirarem, em cerca de 3 meses. Um registro mínimo, com um
        código que não identifica você e a data, é mantido para a exclusão continuar valendo se uma cópia for restaurada.
      </AppText>

      {usesApple ? (
        <>
          <AppText variant="subsection">Acesso pela Apple</AppText>
          <AppText>{APPLE_ACCESS}</AppText>
          {online ? <Button label="Ver instruções da Apple" variant="outline" onPress={openAppleHelp} /> : null}
        </>
      ) : null}

      {/* A linha inteira alterna, para o toque não depender do tamanho da chave; o leitor de tela foca a chave. */}
      <Pressable accessible={false} style={styles.confirm} onPress={() => setUnderstood((value) => !value)}>
        <AppText style={styles.confirmText}>{UNDERSTOOD}</AppText>
        <Toggle value={understood} onValueChange={setUnderstood} label={UNDERSTOOD} />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: Spacing.two },
  list: { gap: Spacing.two },
  confirm: { minHeight: MinTouchTarget, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  confirmText: { flex: 1 },
});
