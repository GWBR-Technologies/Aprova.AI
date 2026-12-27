import { useRouter } from 'expo-router';
import { Target, TrendingUp } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { FilterPills } from '@/components/FilterPills';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Stepper } from '@/components/Stepper';
import { Colors, Vestibulares, type VestibularId } from '@/constants/theme';
import { usuario } from '@/mocks/usuario';

const provas = [
  { id: 'enem', label: 'Enem' },
  { id: 'fuvest', label: 'Fuvest' },
  { id: 'unicamp', label: 'Unicamp' },
] as const;

type Prova = Extract<VestibularId, 'enem' | 'fuvest' | 'unicamp'>;

// Só há estimativa de nota para o Enem nos dados ilustrativos; nas demais provas a tela diz isso em vez de inventar um número.
export function ScoreGoalScreen() {
  const router = useRouter();
  const [prova, setProva] = useState<Prova>('enem');
  const [metas, setMetas] = useState<Record<Prova, number>>({ enem: usuario.objetivoNota, fuvest: 700, unicamp: 700 });
  const meta = metas[prova];
  const estimativa = prova === 'enem' ? usuario.estimativaNota : null;
  const faltam = estimativa === null ? null : Math.max(0, meta - estimativa);

  const ajustar = (delta: number) => setMetas((atual) => ({ ...atual, [prova]: Math.min(1000, Math.max(0, atual[prova] + delta)) }));

  return (
    <Screen
      gap={0}
      header={<ScreenHeader title="Objetivo de nota" icon={Target} />}
      footer={<Button label="Salvar objetivo" variant="accent" onPress={() => router.back()} />}>
      <AppText variant="caption" tone="muted" style={styles.label}>
        Vestibular:
      </AppText>
      <FilterPills options={provas} value={prova} onChange={setProva} />

      <Card padding={20} style={styles.goal}>
        <AppText variant="caption" tone="muted" align="center" style={styles.goalLabel}>
          Nota que eu quero alcançar no {Vestibulares[prova].label}
        </AppText>
        <View style={styles.stepper}>
          <Stepper large label="Objetivo de nota" value={String(meta)} onDecrement={() => ajustar(-10)} onIncrement={() => ajustar(10)} />
        </View>
        <AppText variant="caption" tone="muted" align="center">
          de 1000 pontos
        </AppText>
      </Card>

      <AppText variant="subsection" style={styles.section}>
        Sua distância até lá
      </AppText>
      <Card padding={18}>
        {estimativa === null ? (
          <AppText tone="muted">Ainda não temos uma estimativa de nota para o {Vestibulares[prova].label}. Faça um simulado para começar a acompanhar a distância até o seu objetivo.</AppText>
        ) : (
          <>
            <View style={styles.distance}>
              <View>
                <AppText variant="tiny" tone="muted">
                  Estimativa atual
                </AppText>
                <AppText variant="number">{estimativa}</AppText>
              </View>
              <View style={styles.right}>
                <AppText variant="tiny" tone="muted">
                  Faltam
                </AppText>
                <AppText variant="number" tone="accent">
                  {faltam}
                </AppText>
              </View>
            </View>
            <View style={styles.markerWrap}>
              <ProgressBar value={estimativa / 1000} color={Colors.success} height={10} label={`Estimativa de ${estimativa} em 1000`} />
              <View style={[styles.marker, { left: `${meta / 10}%` }]} />
            </View>
            <View style={styles.scale}>
              <AppText variant="tiny" tone="muted">
                0
              </AppText>
              <AppText variant="tiny" tone="muted">
                1000
              </AppText>
            </View>
          </>
        )}
      </Card>
      <AppText variant="tiny" tone="muted" style={styles.note}>
        Estimativa baseada no seu desempenho em questões e simulados. Não é uma previsão oficial de nota.
      </AppText>

      <Card tone="accent" padding={14} onPress={() => router.push('/cronograma')} accessibilityLabel="Ver cronograma para chegar lá">
        <View style={styles.linkRow}>
          <TrendingUp size={18} color={Colors.primary} strokeWidth={1.8} />
          <AppText variant="label" color={Colors.primary}>
            Ver cronograma para chegar lá
          </AppText>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 12 },
  goal: { marginTop: 22, alignItems: 'center' },
  goalLabel: { marginBottom: 10 },
  stepper: { marginVertical: 4 },
  section: { marginTop: 24, marginBottom: 10 },
  distance: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  right: { alignItems: 'flex-end' },
  markerWrap: { justifyContent: 'center' },
  marker: { position: 'absolute', width: 2, height: 18, backgroundColor: Colors.ink },
  scale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  note: { marginTop: 8, marginBottom: 20 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
