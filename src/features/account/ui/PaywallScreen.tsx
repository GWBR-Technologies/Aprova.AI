import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { SubscriptionView } from '@contracts/queries/get-entitlements.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Monogram } from '@/components/Brand';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { IconChip } from '@/components/IconChip';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { ChartLine, FileText, X, type LucideIcon } from '@/components/icons';
import { Colors, ScreenPadding, Spacing } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { compareAnnual, REFERENCE_PRICES, type PlanPeriod, type PremiumPrices } from '@/core/billing/premium-offer';
import type { StoreOffer } from '@/core/billing/store';
import { isStoreConfigured } from '@/core/billing/store-config';
import { openSubscriptionManagement } from '@/core/billing/subscription';
import { formatReais } from '@/hooks/format-price';
import { useIsOnline } from '@/hooks/use-is-online';
import { useLargeText } from '@/hooks/use-large-text';

import { usePurchase, type PurchaseNotice } from '../queries/use-purchase';
import { useStoreOffer } from '../queries/use-store-offer.query';
import { BILLING_ISSUE, describeSubscription } from './subscription-text';

const periods: Record<PlanPeriod, { tag: string; suffix: string; renewal: string }> = {
  monthly: { tag: 'PLANO MENSAL', suffix: '/mês', renewal: 'Renova automaticamente todo mês, até você cancelar.' },
  annual: { tag: 'PLANO ANUAL', suffix: '/ano', renewal: 'Renova automaticamente todo ano, até você cancelar.' },
};

// Só o que o Premium entrega hoje (spec de assinatura, §2.3).
const benefits: readonly { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: FileText,
    title: 'Correção de redação por IA',
    text: '5 correções por mês em temas do Enem. A nota por competência é uma estimativa, não a oficial da prova.',
  },
  { icon: ChartLine, title: 'Evolução das notas', text: 'As notas das suas redações aparecem no Desempenho.' },
];

const notices: Record<PurchaseNotice, { tone: 'info' | 'warning' | 'error'; message: string }> = {
  pending: { tone: 'info', message: 'O pagamento está pendente. O Premium é liberado quando a loja confirmar.' },
  'other-account': {
    tone: 'error',
    message: 'Esta assinatura é de outra conta do app. Entre com o mesmo login usado na compra.',
  },
  owned: { tone: 'info', message: 'Esta conta da loja já tem a assinatura. Toque em Restaurar compras.' },
  failed: { tone: 'error', message: 'A loja não concluiu a compra. Tente de novo.' },
  nothing: {
    tone: 'warning',
    message: 'Não encontramos assinatura ativa nesta conta da loja. Se você assinou com outro login, Google ou Apple, entre com ele.',
  },
  'restore-failed': { tone: 'error', message: 'Não foi possível restaurar agora. Tente de novo.' },
};

export function PaywallScreen() {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Paywall userId={session.userId} />;
}

function Paywall({ userId }: { userId: string }) {
  const router = useRouter();
  const online = useIsOnline();
  // Com a fonte ampliada, o topo e os botões fixos não deixariam espaço para rolar o resto.
  const large = useLargeText();
  const [period, setPeriod] = useState<PlanPeriod>('monthly');
  const configured = isStoreConfigured();
  const { plan, busy, notice, confirming, delayed, buy, restore } = usePurchase(userId);
  const premium = plan.data?.plan === 'PREMIUM';
  const subscription = plan.data?.subscription ?? null;
  // Em retenção o plano é gratuito, mas a assinatura existe: o caminho é o pagamento, não outra compra.
  const held = !premium && subscription?.billingIssue === true;
  const selling = online && !confirming && plan.data !== undefined && !premium && !held;
  const offer = useStoreOffer(userId, configured && selling);
  const pack = offer.data?.packages[period];
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const hero = (
    <View style={[styles.hero, large && styles.heroInline]}>
      <View style={styles.close}>
        <IconButton icon={X} variant="overlay" color={Colors.onPrimary} accessibilityLabel="Fechar" onPress={close} />
      </View>
      <Monogram size={56} />
      <AppText variant="screenTitle" color={Colors.onPrimary} align="center" style={styles.heroTitle}>
        Aprova.AI Premium
      </AppText>
      <AppText color={Colors.onPrimaryMuted} align="center">
        Correção de redação por inteligência artificial
      </AppText>
    </View>
  );

  let footer = null;
  if (confirming && (premium || delayed)) {
    footer = <Button label="Concluir" onPress={close} />;
  } else if (online && !confirming && subscription && (premium || held)) {
    footer = (
      <Button label="Gerenciar assinatura" variant="outline" onPress={() => void openSubscriptionManagement(subscription.store)} />
    );
  } else if (selling) {
    const unavailable = !configured
      ? 'A assinatura ainda não está disponível.'
      : offer.isPending
        ? 'Carregando os preços da loja…'
        : !offer.data
          ? 'Não foi possível falar com a loja.'
          : undefined;
    footer = (
      <>
        <Button
          variant="accent"
          label="Assinar agora"
          loading={busy === 'purchase'}
          disabled={!pack || busy !== null}
          disabledReason={unavailable}
          onPress={() => pack && void buy(pack)}
        />
        {configured ? (
          <Button
            variant="outline"
            label="Restaurar compras"
            loading={busy === 'restore'}
            disabled={busy !== null}
            onPress={() => void restore()}
          />
        ) : null}
        <AppText variant="tiny" tone="muted" align="center">
          A cobrança é feita pela loja de aplicativos, que mostra o valor final antes da compra.
        </AppText>
      </>
    );
  }
  const actions = footer ? <View style={[styles.footer, large && styles.footerInline]}>{footer}</View> : null;

  return (
    <Screen
      gap={0}
      header={large ? undefined : hero}
      footer={large ? undefined : actions}
      contentStyle={large && styles.content}
    >
      {large ? hero : null}

      <View style={styles.benefits}>
        {benefits.map((benefit) => (
          <View key={benefit.title} style={styles.benefit}>
            <IconChip icon={benefit.icon} size={32} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{benefit.title}</AppText>
              <AppText variant="caption" tone="muted">
                {benefit.text}
              </AppText>
            </View>
          </View>
        ))}
      </View>

      {confirming ? (
        <Confirmation active={premium} delayed={delayed} />
      ) : !online ? (
        <OfflineNotice message="A assinatura precisa de internet." />
      ) : plan.isError ? (
        <Banner tone="error" announce message="Não foi possível carregar seu plano. Verifique a conexão e tente de novo.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void plan.refetch()} />
        </Banner>
      ) : plan.data === undefined ? (
        <ActivityIndicator accessibilityLabel="Carregando seu plano" />
      ) : premium ? (
        <Current subscription={subscription} />
      ) : held ? (
        <Banner tone="warning" message={BILLING_ISSUE} />
      ) : (
        <>
          {notice ? <Banner tone={notices[notice].tone} announce message={notices[notice].message} /> : null}
          {!configured ? (
            <Prices prices={REFERENCE_PRICES} period={period} onPeriod={setPeriod} />
          ) : offer.data ? (
            <Prices prices={offer.data.prices} store={offer.data} period={period} onPeriod={setPeriod} />
          ) : offer.isPending ? (
            <ActivityIndicator accessibilityLabel="Carregando os preços" />
          ) : (
            <Button label="Tentar de novo" variant="tonal" onPress={() => void offer.refetch()} />
          )}
        </>
      )}

      {large ? actions : null}
    </Screen>
  );
}

function Prices({
  prices,
  store,
  period,
  onPeriod,
}: {
  prices: PremiumPrices;
  /** Ausente, os preços são os de referência. */
  store?: StoreOffer;
  period: PlanPeriod;
  onPeriod: (period: PlanPeriod) => void;
}) {
  const { perMonth, saving, savingPercent } = compareAnnual(prices);
  const current = periods[period];
  // Em outra moeda, o app não formata valor: mostra o que a loja escreveu.
  const inReais = !store || store.currency === 'BRL';
  const monthlyEquivalent = store ? store.annualPerMonth : formatReais(perMonth);

  return (
    <>
      <Segmented
        options={[
          { id: 'monthly', label: 'Mensal' },
          {
            id: 'annual',
            label: 'Anual',
            badge:
              savingPercent > 0 ? (
                <Chip label={`-${savingPercent}%`} tone="accent" background={Colors.accent} color={Colors.onAccent} />
              ) : null,
          },
        ]}
        value={period}
        onChange={onPeriod}
      />

      <Card padding={18} style={styles.price}>
        <AppText variant="tag" color={Colors.primary} align="center">
          {current.tag}
        </AppText>
        <AppText variant="display" align="center" style={styles.priceValue}>
          {prices[period].label}
          <AppText variant="body" tone="muted">
            {current.suffix}
          </AppText>
        </AppText>
        {period === 'annual' && saving > 0 && monthlyEquivalent ? (
          <AppText variant="caption" align="center">
            Equivale a {monthlyEquivalent} por mês{inReais ? `: economia de ${formatReais(saving)} por ano` : ''}.
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted" align="center">
          {current.renewal}
        </AppText>
      </Card>
    </>
  );
}

function Confirmation({ active, delayed }: { active: boolean; delayed: boolean }) {
  if (active) return <Banner tone="success" announce message="Tudo certo: o Premium está ativo." />;
  if (delayed) {
    return (
      <Banner tone="info" announce message="Sua compra foi registrada. A liberação continua em segundo plano; você pode sair desta tela." />
    );
  }
  return (
    <>
      <Banner tone="info" announce message="Confirmando sua assinatura…" />
      <ActivityIndicator accessibilityLabel="Confirmando" />
    </>
  );
}

function Current({ subscription }: { subscription: SubscriptionView | null }) {
  return (
    <>
      <Banner tone="success" message={['Você já é Premium.', subscription && describeSubscription(subscription)].filter(Boolean).join(' ')} />
      {subscription?.billingIssue ? <Banner tone="warning" message={BILLING_ISSUE} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { backgroundColor: Colors.primary, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 22, alignItems: 'center', gap: 8 },
  heroInline: { marginHorizontal: -ScreenPadding, marginBottom: Spacing.four },
  // Sobre o topo, para não empurrar o preço e a renovação para baixo dos botões.
  close: { position: 'absolute', top: 14, right: 24, zIndex: 1 },
  heroTitle: { fontSize: 22, lineHeight: 28, marginTop: 6 },
  content: { paddingTop: 0 },
  benefits: { gap: 14, marginBottom: 22, marginTop: Spacing.two },
  benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  price: { marginTop: 14, borderColor: Colors.primary, borderWidth: 1.5, gap: 4 },
  priceValue: { marginVertical: 2 },
  footer: { gap: 8 },
  footerInline: { marginTop: Spacing.four },
});
