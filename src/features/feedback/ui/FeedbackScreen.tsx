import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import type { FeedbackReason, FeedbackScreen as Origin } from '@contracts/commands/submit-feedback.command';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import type { ReportedQuestion } from '@/constants/feedback';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import type { Delivery } from '@/core/outbox/commands';
import { useIsOnline } from '@/hooks/use-is-online';

import { submitFeedback } from '../commands/submit-feedback.command';
import { ReasonList } from './ReasonList';

// O contrato limita o texto a 500 caracteres.
const MESSAGE_MAX = 500;

export type FeedbackScreenProps = {
  screen: Origin;
  /** `null`: relato geral, aberto pelas Configurações. */
  question: ReportedQuestion | null;
  onClose: () => void;
};

export function FeedbackScreen(props: FeedbackScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Form userId={session.userId} {...props} />;
}

function Form({ userId, screen, question, onClose }: FeedbackScreenProps & { userId: string }) {
  const [reason, setReason] = useState<FeedbackReason | null>(question ? null : 'other');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const online = useIsOnline();
  const header = <ScreenHeader title={question ? 'Relatar um problema' : 'Enviar feedback'} onBack={onClose} />;
  const messageRequired = reason === 'other';
  const missing = !reason ? 'Escolha o que está errado.' : messageRequired && !message.trim() ? 'Descreva o que aconteceu.' : null;

  async function send() {
    if (!reason) return;
    setSending(true);
    const result = await submitFeedback(userId, { reason, message, question, screen }).catch(() => 'failed' as const);
    setSending(false);
    setDelivery(result);
  }

  if (delivery === 'received' || delivery === 'queued') {
    return (
      <Screen header={header} footer={<Button label="Concluir" onPress={onClose} />}>
        {delivery === 'received' ? (
          <Banner tone="success" announce message="Recebemos o seu relato. Obrigado por ajudar." />
        ) : (
          <Banner
            tone="info"
            announce
            message={
              online
                ? 'Seu relato ficou guardado no aparelho. O app tenta enviar de novo sozinho.'
                : 'Seu relato ficou guardado no aparelho e será enviado quando houver conexão.'
            }
          />
        )}
      </Screen>
    );
  }

  return (
    <Screen
      header={header}
      footer={
        <Button
          label="Enviar"
          variant="accent"
          loading={sending}
          disabled={missing !== null}
          disabledReason={missing ?? undefined}
          onPress={() => void send()}
        />
      }
    >
      {delivery === 'failed' ? (
        <Banner tone="error" announce message="Não foi possível enviar este relato. Tente de novo." />
      ) : null}
      {question ? (
        <>
          <AppText variant="bodyStrong">O que está errado?</AppText>
          <ReasonList value={reason} onChange={setReason} />
        </>
      ) : (
        <AppText tone="muted">Conte o que aconteceu ou o que poderia melhorar.</AppText>
      )}
      <View style={styles.field}>
        <AppText variant="bodyStrong">{messageRequired ? 'Descreva o que aconteceu' : 'Detalhes (opcional)'}</AppText>
        <TextInput
          accessibilityLabel={messageRequired ? 'Descreva o que aconteceu' : 'Detalhes (opcional)'}
          accessibilityHint="Não escreva dados pessoais."
          value={message}
          onChangeText={setMessage}
          maxLength={MESSAGE_MAX}
          multiline
          textAlignVertical="top"
          style={styles.input}
        />
        <AppText variant="tiny" tone="muted">
          Não escreva dados pessoais, como nome, e-mail ou telefone. {message.length} de {MESSAGE_MAX} caracteres.
        </AppText>
      </View>
      {question ? (
        <AppText variant="tiny" tone="muted">
          Vão junto a identificação da questão, a alternativa marcada e a versão do app e do sistema.
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.two },
  input: {
    ...Typography.body,
    minHeight: 120,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.md,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
    color: Colors.ink,
  },
});
