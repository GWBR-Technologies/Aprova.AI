import { ActivityIndicator, StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Spacing } from '@/constants/theme';
import { isStoreConfigured } from '@/core/billing/store-config';
import { openSubscriptionManagement } from '@/core/billing/subscription';
import { formatDayMonth } from '@/hooks/format-day-month';

import { usePlan } from '../queries/use-plan.query';
import { BILLING_ISSUE, describeSubscription } from './subscription-text';

export type PlanCardProps = {
  userId: string;
  onSeePlans: () => void;
};

export function PlanCard({ userId, onSeePlans }: PlanCardProps) {
  const plan = usePlan(userId);

  if (plan.isPending) {
    return (
      <Card style={styles.card}>
        <ActivityIndicator accessibilityLabel="Carregando seu plano" />
        <AppText variant="caption" tone="muted">
          Carregando seu plano…
        </AppText>
      </Card>
    );
  }

  if (plan.isError) {
    return (
      <Banner tone="error" announce message="Não foi possível carregar seu plano. Verifique a conexão e tente de novo.">
        <Button label="Tentar de novo" variant="outline" onPress={() => void plan.refetch()} />
      </Banner>
    );
  }

  const { plan: name, essayQuota, subscription } = plan.data;
  const problem = subscription?.billingIssue ? (
    <AppText variant="caption" tone="error">
      {BILLING_ISSUE}
    </AppText>
  ) : null;
  const manage = subscription ? (
    <Button
      size="sm"
      variant="outline"
      label="Gerenciar assinatura"
      onPress={() => void openSubscriptionManagement(subscription.store)}
    />
  ) : null;

  if (name === 'PREMIUM' && essayQuota) {
    return (
      <Card style={styles.card}>
        <AppText variant="bodyStrong">Plano Premium</AppText>
        <AppText variant="caption" tone="muted">
          Correções de redação neste mês: {essayQuota.used} de {essayQuota.limit} usadas. Renova em{' '}
          {formatDayMonth(essayQuota.resetsAt)}.
        </AppText>
        {subscription ? (
          <AppText variant="caption" tone="muted">
            {describeSubscription(subscription)}
          </AppText>
        ) : null}
        {problem}
        {manage}
      </Card>
    );
  }

  return (
    <Card tone="accent" style={styles.card}>
      <AppText variant="bodyStrong">Plano gratuito</AppText>
      {problem ?? (
        <AppText variant="caption" tone="muted">
          A correção de redação por IA é um recurso Premium.
          {isStoreConfigured() ? '' : ' A assinatura ainda não está disponível neste app.'}
        </AppText>
      )}
      {manage ?? <Button size="sm" variant="accent" label="Ver planos" onPress={onSeePlans} />}
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: Spacing.two } });
