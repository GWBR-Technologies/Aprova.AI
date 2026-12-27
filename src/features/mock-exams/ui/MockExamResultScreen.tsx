import { useRouter } from 'expo-router';
import { CircleCheck, TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { IconChip } from '@/components/IconChip';
import { Ring } from '@/components/Ring';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatBox } from '@/components/StatBox';
import { Colors } from '@/constants/theme';
import { resultadoSimulado as r } from '@/mocks/simulados';

function duracao(segundos: number) {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  return `${h}h${String(m).padStart(2, '0')}`;
}

function minutosPorQuestao(segundos: number, total: number) {
  const media = Math.round(segundos / total);
  return `${Math.floor(media / 60)}min${String(media % 60).padStart(2, '0')}`;
}

export function MockExamResultScreen() {
  const router = useRouter();
  const erradas = r.total - r.acertos;

  return (
    <Screen
      gap={0}
      header={<ScreenHeader title={r.titulo} />}
      footer={
        <View style={styles.footer}>
          <View style={styles.flex}>
            <Button label="Revisar erros" variant="accent" onPress={() => router.push('/fila-revisao')} />
          </View>
          <View style={styles.flex}>
            <Button label="Voltar" variant="outline" onPress={() => router.back()} />
          </View>
        </View>
      }>
      <Card tone="primary" padding={20}>
        <AppText variant="display" color={Colors.onPrimary} align="center">
          {r.notaEstimada}
        </AppText>
        <AppText variant="caption" color={Colors.onPrimaryMuted} align="center">
          de 1000 pontos estimados
        </AppText>
        <View style={styles.heroStats}>
          <View style={styles.heroStat}>
            <AppText variant="number" color={Colors.onPrimary}>
              {r.acertos}/{r.total}
            </AppText>
            <AppText variant="tiny" color={Colors.onPrimaryMuted}>
              acertos
            </AppText>
          </View>
          <View style={styles.heroStat}>
            <AppText variant="number" color={Colors.onPrimary}>
              {duracao(r.tempoGastoSeg)}
            </AppText>
            <AppText variant="tiny" color={Colors.onPrimaryMuted}>
              de {duracao(r.tempoTotalSeg)}
            </AppText>
          </View>
          <View style={styles.heroStat}>
            <AppText variant="number" color={Colors.successOnPrimary}>
              +{r.deltaAnterior}
            </AppText>
            <AppText variant="tiny" color={Colors.onPrimaryMuted}>
              vs. anterior
            </AppText>
          </View>
        </View>
      </Card>

      <View style={styles.statRow}>
        <StatBox value={minutosPorQuestao(r.tempoGastoSeg, r.total)} label="por questão" />
        <StatBox value={`${Math.round((r.acertos / r.total) * 100)}%`} label="acerto geral" valueColor={Colors.successText} />
        <StatBox value={String(erradas)} label="para revisar" />
      </View>

      <AppText variant="subsection" style={styles.section}>
        Desempenho por área
      </AppText>
      <View style={styles.rings}>
        {r.areas.map((area) => {
          const fracao = area.acertos / area.total;
          return (
            <View key={area.nome} style={styles.ringItem} accessible accessibilityLabel={`${area.nome}: ${area.acertos} de ${area.total}, ${Math.round(fracao * 100)}%`}>
              <Ring size={78} stroke={9} progress={fracao} color={Colors.success}>
                <AppText variant="bodyStrong">{Math.round(fracao * 100)}%</AppText>
              </Ring>
              <AppText variant="label">{area.nome}</AppText>
              <AppText variant="tiny" tone="muted">
                {area.acertos}/{area.total}
              </AppText>
            </View>
          );
        })}
      </View>

      <AppText variant="subsection" style={styles.section}>
        Onde focar
      </AppText>
      <Card padding={13}>
        <View style={styles.focus}>
          <IconChip icon={TriangleAlert} background={Colors.accentTint} color={Colors.warning} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{r.focar.tema}</AppText>
            <AppText variant="caption" tone="muted">
              {r.focar.erros} questões erradas nesta prova
            </AppText>
          </View>
        </View>
      </Card>

      <Card tone="success" padding={13} style={styles.queue}>
        <View style={styles.focus}>
          <CircleCheck size={20} color={Colors.success} strokeWidth={2} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong" color={Colors.successText}>
              {erradas} questões erradas adicionadas à fila
            </AppText>
            <AppText variant="caption" tone="muted">
              Prontas para revisar quando você quiser
            </AppText>
          </View>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footer: { flexDirection: 'row', gap: 10 },
  heroStats: { flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: Colors.onPrimaryOverlay },
  heroStat: { alignItems: 'center' },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  section: { marginTop: 24, marginBottom: 12 },
  rings: { flexDirection: 'row', justifyContent: 'space-around' },
  ringItem: { alignItems: 'center', gap: 4 },
  focus: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  queue: { marginTop: 14 },
});
