import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Monogram } from '@/components/Brand';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { IconChip } from '@/components/IconChip';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { ChartLine, FileText, X, type LucideIcon } from '@/components/icons';
import { Colors, ScreenPadding, Spacing } from '@/constants/theme';
import { compareAnnual, REFERENCE_PRICES, type PlanPeriod } from '@/core/billing/premium-offer';
import { formatReais } from '@/hooks/format-price';
import { useLargeText } from '@/hooks/use-large-text';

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

export function PaywallScreen() {
  const router = useRouter();
  const [period, setPeriod] = useState<PlanPeriod>('monthly');
  const prices = REFERENCE_PRICES;
  const { perMonth, saving, savingPercent } = compareAnnual(prices);
  const current = periods[period];

  // Com a fonte ampliada, o topo e o botão fixos não deixariam espaço para rolar o resto.
  const large = useLargeText();

  const hero = (
    <View style={[styles.hero, large && styles.heroInline]}>
      <View style={styles.close}>
        <IconButton
          icon={X}
          variant="overlay"
          color={Colors.onPrimary}
          accessibilityLabel="Fechar"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </View>
      <Monogram size={56} />
      <AppText variant="screenTitle" color={Colors.onPrimary} align="center" style={styles.heroTitle}>
        Aprova.Ai Premium
      </AppText>
      <AppText color={Colors.onPrimaryMuted} align="center">
        Correção de redação por inteligência artificial
      </AppText>
    </View>
  );

  const footer = (
    <View style={[styles.footer, large && styles.footerInline]}>
      {/* Sem pagamento integrado, o botão não finge uma assinatura. */}
      <Button
        variant="accent"
        label="Assinar agora"
        disabled
        disabledReason="A assinatura ainda não está disponível."
        onPress={() => undefined}
      />
      <AppText variant="tiny" tone="muted" align="center">
        A cobrança é feita pela loja de aplicativos, que mostra o valor final antes da compra.
      </AppText>
    </View>
  );

  return (
    <Screen gap={0} header={large ? undefined : hero} footer={large ? undefined : footer} contentStyle={large && styles.content}>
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
        onChange={setPeriod}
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
        {period === 'annual' && saving > 0 ? (
          <AppText variant="caption" align="center">
            Equivale a {formatReais(perMonth)} por mês: economia de {formatReais(saving)} por ano.
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted" align="center">
          {current.renewal}
        </AppText>
      </Card>

      {large ? footer : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { backgroundColor: Colors.primary, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 26, alignItems: 'center', gap: 8 },
  heroInline: { marginHorizontal: -ScreenPadding, marginBottom: Spacing.four },
  close: { alignSelf: 'flex-end' },
  heroTitle: { fontSize: 22, lineHeight: 28, marginTop: 6 },
  content: { paddingTop: 0 },
  benefits: { gap: 14, marginBottom: 22, marginTop: Spacing.two },
  benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  price: { marginTop: 14, borderColor: Colors.primary, borderWidth: 1.5, gap: 4 },
  priceValue: { marginVertical: 2 },
  footer: { gap: 8 },
  footerInline: { marginTop: Spacing.four },
});
