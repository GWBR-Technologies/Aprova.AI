import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { FilterPills } from '@/components/FilterPills';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Stepper } from '@/components/Stepper';
import { Target, TrendingUp } from '@/components/icons';
import { Colors, Vestibulares, type VestibularId } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { saveStudyProfile, useStudyProfile } from '@/core/study/profile';
import { usuario } from '@/mocks/usuario';

const provas = [
  { id: 'enem', label: 'Enem' },
  { id: 'fuvest', label: 'Fuvest' },
  { id: 'unicamp', label: 'Unicamp' },
] as const;

type Prova = Extract<VestibularId, 'enem' | 'fuvest' | 'unicamp'>;

/** Ponto de partida do contador quando o aluno ainda não tem objetivo; só vale depois do toque. */
const STARTING_GOAL = 700;

export type ScoreGoalScreenProps = {
  /** Acrescenta a distância até o objetivo com a estimativa de exemplo (só em desenvolvimento). */
  preview?: boolean;
};

export function ScoreGoalScreen(props: ScoreGoalScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Goal userId={session.userId} {...props} />;
}

// Não há contrato de estimativa de nota: fora da prévia a tela guarda o objetivo e não calcula distância.
function Goal({ userId, preview = false }: ScoreGoalScreenProps & { userId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const profile = useStudyProfile(userId);
  const [prova, setProva] = useState<Prova>('enem');
  const [ajustes, setAjustes] = useState<Partial<Record<Prova, number>>>({});
  const [salvando, setSalvando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const meta = ajustes[prova] ?? profile.data?.scoreGoals[prova] ?? null;
  const estimativa = preview && prova === 'enem' ? usuario.estimativaNota : null;
  const faltam = estimativa === null || meta === null ? null : Math.max(0, meta - estimativa);

  const ajustar = (delta: number) =>
    setAjustes((atual) => ({ ...atual, [prova]: meta === null ? STARTING_GOAL : Math.min(1000, Math.max(0, meta + delta)) }));

  const salvar = async () => {
    setSalvando(true);
    setFalhou(false);
    try {
      const delivery = await saveStudyProfile(queryClient, userId, { scoreGoals: ajustes });
      if (delivery !== 'failed') return router.back();
    } catch {
      // Sem conseguir gravar no aparelho, o aluno tenta de novo.
    }
    setSalvando(false);
    setFalhou(true);
  };

  return (
    <Screen
      gap={0}
      header={<ScreenHeader title="Objetivo de nota" icon={Target} />}
      footer={
        <Button
          label="Salvar objetivo"
          variant="accent"
          disabled={Object.keys(ajustes).length === 0}
          loading={salvando}
          onPress={() => void salvar()}
        />
      }>
      <AppText variant="caption" tone="muted" style={styles.label}>
        Vestibular:
      </AppText>
      <FilterPills options={provas} value={prova} onChange={setProva} />

      <Card padding={20} style={styles.goal}>
        <AppText variant="caption" tone="muted" align="center" style={styles.goalLabel}>
          Nota que eu quero alcançar no {Vestibulares[prova].label}
        </AppText>
        <View style={styles.stepper}>
          {profile.isPending && profile.fetchStatus === 'fetching' ? (
            <ActivityIndicator accessibilityLabel="Carregando seu objetivo" />
          ) : (
            <Stepper
              large
              label="Objetivo de nota"
              value={meta === null ? '—' : String(meta)}
              onDecrement={() => ajustar(-10)}
              onIncrement={() => ajustar(10)}
            />
          )}
        </View>
        {/* A escala de 1000 pontos é a do Enem; as outras bancas têm a delas. */}
        <AppText variant="caption" tone="muted" align="center">
          {prova === 'enem' ? 'de 1000 pontos' : 'pontos'}
        </AppText>
      </Card>

      {falhou ? <Banner tone="error" announce message="Não foi possível salvar o objetivo. Tente de novo." /> : null}
      {preview ? (
        <>
          <AppText variant="subsection" style={styles.section}>
            Sua distância até lá
          </AppText>
          <Card padding={18}>
            {estimativa === null || meta === null ? (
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
        </>
      ) : null}

      <Card
        tone="accent"
        padding={14}
        onPress={() => router.push('/cronograma')}
        accessibilityLabel="Ver cronograma para chegar lá"
        // Sem a prévia, o cartão vem logo abaixo do objetivo e precisa do próprio respiro.
        style={preview ? undefined : styles.linkAlone}
      >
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
  linkAlone: { marginTop: 20 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
