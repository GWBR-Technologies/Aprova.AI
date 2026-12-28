import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Monogram } from '@/components/Brand';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { IconChip } from '@/components/IconChip';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Toggle } from '@/components/Toggle';
import { Ban, Clock, FileText, Flame, UserCheck, X, type LucideIcon } from '@/components/icons';
import { Colors } from '@/constants/theme';

type Plano = 'mensal' | 'anual';

const planos = {
  mensal: { rotulo: 'PLANO MENSAL', valor: 19.9, nota: 'Cobrado mensalmente, sem fidelidade' },
  anual: { rotulo: 'PLANO ANUAL', valor: 14.9, nota: 'R$ 178,80 por ano, economia de R$ 60' },
} as const;

const addonValor = 25;

const beneficios: readonly { icone: LucideIcon; titulo: string; texto: string }[] = [
  { icone: Ban, titulo: 'Zero anúncios', texto: 'Nenhum banner ou anúncio recompensado, em nenhuma tela' },
  { icone: FileText, titulo: 'Correção de redação por IA', texto: '5 correções por mês, com nota estimada e gráfico de evolução' },
  { icone: Flame, titulo: 'XP em dobro e proteção de sequência', texto: 'Recupera 1 dia perdido de streak por semana' },
  { icone: Clock, titulo: 'Simulados e trilha sem limite', texto: 'Todas as provas anteriores liberadas, badges exclusivas' },
];

function moeda(valor: number) {
  return `R$ ${valor.toFixed(2).replace('.', ',')}`;
}

// Preços ilustrativos de docs/DESIGN.md §1. O plano anual e a soma anual + add-on aguardam validação do negócio.
export function PaywallScreen() {
  const router = useRouter();
  const [plano, setPlano] = useState<Plano>('mensal');
  const [addon, setAddon] = useState(false);
  const atual = planos[plano];
  const total = atual.valor + (addon ? addonValor : 0);

  return (
    <Screen
      gap={0}
      header={
        <View style={styles.hero}>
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
          <AppText variant="screenTitle" color={Colors.onPrimary} style={styles.heroTitle}>
            Aprova.Ai Premium
          </AppText>
          <AppText color={Colors.onPrimaryMuted} align="center">
            Estude sem interrupção até o dia da sua prova
          </AppText>
        </View>
      }
      footer={
        <View style={styles.footer}>
          {/* Sem pagamento integrado, o botão não finge uma assinatura. */}
          <Button
            variant="accent"
            label="Assinar agora"
            disabled
            disabledReason="A assinatura ainda não está disponível."
            onPress={() => undefined}
          />
          <AppText variant="tiny" tone="muted" align="center">
            Cancele quando quiser. A cobrança é feita pela loja de aplicativos.
          </AppText>
        </View>
      }>
      <View style={styles.benefits}>
        {beneficios.map((b) => (
          <View key={b.titulo} style={styles.benefit}>
            <IconChip icon={b.icone} size={32} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{b.titulo}</AppText>
              <AppText variant="caption" tone="muted">
                {b.texto}
              </AppText>
            </View>
          </View>
        ))}
      </View>

      <Segmented
        options={[
          { id: 'mensal', label: 'Mensal' },
          { id: 'anual', label: 'Anual', badge: <Chip label="-25%" tone="accent" background={Colors.accent} color={Colors.onAccent} /> },
        ]}
        value={plano}
        onChange={setPlano}
      />

      <Card padding={18} style={styles.price} accessibilityLabel={`${atual.rotulo}, ${moeda(atual.valor)} por mês`}>
        <AppText variant="tag" color={Colors.primary} align="center">
          {atual.rotulo}
        </AppText>
        <AppText variant="display" align="center" style={styles.priceValue}>
          {moeda(atual.valor)}
          <AppText variant="body" tone="muted">
            /mês
          </AppText>
        </AppText>
        <AppText variant="caption" tone="muted" align="center">
          {atual.nota}
        </AppText>
      </Card>

      <Card tone="accent" padding={16} style={styles.addon}>
        <View style={styles.addonRow}>
          <IconChip icon={UserCheck} background={Colors.surfaceRaised} color={Colors.accentText} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">+ Revisão humana da redação</AppText>
            <AppText variant="caption" tone="muted">
              Cada redação é corrigida pela IA e revisada por um corretor humano em até 48h.
            </AppText>
          </View>
          <Toggle label="Ativar revisão humana da redação" value={addon} onValueChange={setAddon} activeColor={Colors.accentPressed} />
        </View>
        <View style={styles.addonFoot}>
          <AppText variant="caption" tone="muted">
            + {moeda(addonValor)}/mês
          </AppText>
          <AppText variant="label" accessibilityLiveRegion="polite">
            Total: {moeda(total)}/mês
          </AppText>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { backgroundColor: Colors.primary, paddingHorizontal: 24, paddingTop: 14, paddingBottom: 26, alignItems: 'center', gap: 8 },
  close: { alignSelf: 'flex-end' },
  heroTitle: { fontSize: 22, lineHeight: 28, marginTop: 6 },
  benefits: { gap: 14, marginBottom: 22 },
  benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  price: { marginTop: 14, borderColor: Colors.primary, borderWidth: 1.5, gap: 4 },
  priceValue: { marginVertical: 2 },
  addon: { marginTop: 12 },
  addonRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  addonFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.accentBorder },
  footer: { gap: 8 },
});
