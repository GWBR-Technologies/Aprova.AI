import { useRouter } from 'expo-router';
import { Book, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, MinTouchTarget, Vestibulares } from '@/constants/theme';
import { materiaAtual, temas } from '@/mocks/estudo';

// Molde por matéria (DESIGN.md §10): outras matérias trocam apenas nome, ícone, temas e métricas.
export function StudyScreen({ preview = false }: { preview?: boolean }) {
  return preview ? (
    <StudyPreview />
  ) : (
    <Screen header={<ScreenHeader title="Estudo" icon={Book} leading="none" />}>
      <EmptyState icon={Book} title="Questões indisponíveis" message="As questões ainda não estão disponíveis nesta versão do app." />
    </Screen>
  );
}

function StudyPreview() {
  const router = useRouter();

  return (
    <Screen
      gap={0}
      header={
        <ScreenHeader
          title={materiaAtual.nome}
          icon={Book}
          leading="none"
          right={<Chip centered label="ENEM" color={Vestibulares.enem.color} background={Colors.primaryTint} />}
        />
      }>
      <View style={styles.tabs} accessibilityRole="tablist">
        <View style={[styles.tab, styles.tabActive]} accessibilityRole="tab" accessibilityState={{ selected: true }}>
          <AppText variant="label" color={Colors.primary}>
            Questões
          </AppText>
        </View>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: false }} onPress={() => router.push('/revisao-conteudo')} style={styles.tab}>
          <AppText variant="label" tone="muted">
            Revisão
          </AppText>
        </Pressable>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: false }} onPress={() => router.push('/fila-revisao')} style={styles.tab}>
          <AppText variant="label" tone="muted">
            Erros anteriores
          </AppText>
        </Pressable>
      </View>

      <Card tone="accent" padding={14} style={styles.summary}>
        <AppText variant="caption" tone="muted">
          {materiaAtual.respondidas} questões respondidas · esta é sua matéria com maior espaço para evoluir
        </AppText>
        <View style={styles.summaryBar}>
          <ProgressBar value={materiaAtual.acerto / 100} color={Colors.warning} height={6} label="Acerto geral em Matemática" />
        </View>
        <AppText variant="label">{materiaAtual.acerto}% de acerto</AppText>
      </Card>

      <AppText variant="subsection" style={styles.section}>
        Temas
      </AppText>
      <View style={styles.list}>
        {temas.map((tema) => (
          <Card key={tema.id} padding={14} onPress={() => router.push('/questao')} accessibilityLabel={tema.nome}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{tema.nome}</AppText>
                <AppText variant="caption" tone="muted">
                  {tema.acerto === null ? 'Ainda sem questões respondidas' : `${tema.respondidas} respondidas · ${tema.acerto}% de acerto`}
                </AppText>
                {tema.acerto !== null ? (
                  <View style={styles.bar}>
                    <ProgressBar value={tema.acerto / 100} height={5} />
                  </View>
                ) : null}
              </View>
              <ChevronRight size={16} color={Colors.inkMuted} />
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 16, borderBottomWidth: 1, borderBottomColor: Colors.border, marginBottom: 16 },
  tab: { minHeight: MinTouchTarget, justifyContent: 'center', paddingHorizontal: 4, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: Colors.primary },
  summary: { gap: 8 },
  summaryBar: { marginVertical: 2 },
  section: { marginTop: 22, marginBottom: 10 },
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bar: { marginTop: 8 },
});
