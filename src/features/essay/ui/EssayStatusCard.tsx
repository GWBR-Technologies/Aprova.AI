import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Spacing } from '@/constants/theme';

import type { EssayScreenState } from '../queries/essay.mapper';
import { failureCopy, stateMessage } from './essay-messages';

export type EssayStatusCardProps = {
  state: EssayScreenState;
  quota: { limit: number; resetsAt: string } | null;
  /** Reabre as fotos guardadas no aparelho. */
  onReview: () => void;
  /** Fotografa de novo, com o mesmo tema. */
  onRetake: () => void;
  onDiscard: () => void;
};

const ACTION_LABEL = { review: 'Revisar e reenviar', consent: 'Autorizar e reenviar', retake: 'Fotografar de novo' };

export function EssayStatusCard({ state, quota, onReview, onRetake, onDiscard }: EssayStatusCardProps) {
  if (state.kind === 'failed') {
    const copy = failureCopy(state.reason, quota?.limit ?? null, quota?.resetsAt ?? null);
    return (
      <Banner tone="error" announce message={copy.message}>
        <View style={styles.actions}>
          {copy.action ? (
            <Button
              label={ACTION_LABEL[copy.action]}
              variant="outline"
              onPress={copy.action === 'retake' ? onRetake : onReview}
            />
          ) : null}
          <Button label="Descartar" variant="outline" onPress={onDiscard} />
        </View>
      </Banner>
    );
  }

  const message = stateMessage(state);
  switch (state.kind) {
    case 'sending':
      return (
        <Banner tone="info" announce message={message}>
          <ActivityIndicator accessibilityLabel="Enviando" />
        </Banner>
      );
    case 'received':
      return <Banner tone="success" announce message={message} />;
    case 'completed':
      // Com resultado, a tela de resultado ocupa o lugar deste cartão.
      return (
        <Banner tone="success" announce message={message}>
          <AppText tone="muted">O resultado não está disponível no momento. Tente de novo mais tarde.</AppText>
        </Banner>
      );
    case 'loading':
      return <ActivityIndicator accessibilityLabel="Carregando" />;
    case 'queued-locally':
      return (
        <Banner tone="warning" announce message={message}>
          <View style={styles.actions}>
            <Button label="Cancelar envio" variant="outline" onPress={onDiscard} />
          </View>
        </Banner>
      );
    case 'not-found':
      return <Banner tone="error" announce message={message} />;
    case 'processing':
      return <Banner tone="info" announce={!state.stalled} message={message} />;
  }
}

const styles = StyleSheet.create({
  actions: { gap: Spacing.two, marginTop: Spacing.two },
});
