import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DailyStudyMinutes, ExamHorizon, ExamId, StudyArea, StudyProfileView } from '@contracts/queries/get-study-profile.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, Radius, Vestibulares } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { saveStudyProfile, useStudyProfile } from '@/core/study/profile';

type Opcao = { id: string; label: string; cor?: string };
type Chave = 'vestibular' | 'prova' | 'tempo' | 'dificuldade';
type Pergunta = { id: Chave; titulo: string; ajuda: string; opcoes: readonly Opcao[] };
type Respostas = Partial<Record<Chave, string>>;

// Os ids das opções são os valores do contrato. Ainda não há regra que personalize o app com as
// respostas, então os textos de ajuda não prometem isso.
const perguntas: readonly Pergunta[] = [
  {
    id: 'vestibular',
    titulo: 'Qual vestibular você está priorizando agora?',
    ajuda: 'Você pode mudar isso depois nas configurações.',
    opcoes: [
      { id: 'enem', label: 'Enem', cor: Vestibulares.enem.color },
      { id: 'fuvest', label: 'Fuvest', cor: Vestibulares.fuvest.color },
      { id: 'unicamp', label: 'Unicamp', cor: Vestibulares.unicamp.color },
      { id: 'outros', label: 'Outro vestibular' },
    ],
  },
  {
    id: 'prova',
    titulo: 'Quando é a sua prova?',
    ajuda: 'Uma estimativa basta. Você pode mudar depois.',
    opcoes: [
      { id: 'up-to-3-months', label: 'Em até 3 meses' },
      { id: '3-to-6-months', label: 'Entre 3 e 6 meses' },
      { id: 'over-6-months', label: 'Daqui a mais de 6 meses' },
      { id: 'undecided', label: 'Ainda não sei' },
    ],
  },
  {
    id: 'tempo',
    titulo: 'Quanto tempo você consegue estudar por dia?',
    ajuda: 'Pode ser pouco. O importante é manter a rotina.',
    opcoes: [
      { id: '30', label: 'Até 30 minutos' },
      { id: '60', label: 'Cerca de 1 hora' },
      { id: '120', label: 'Cerca de 2 horas' },
      { id: '180', label: '3 horas ou mais' },
    ],
  },
  {
    id: 'dificuldade',
    titulo: 'Em qual área você sente mais dificuldade?',
    ajuda: 'Você pode mudar depois.',
    opcoes: [
      { id: 'linguagens', label: 'Linguagens' },
      { id: 'matematica', label: 'Matemática' },
      { id: 'natureza', label: 'Ciências da Natureza' },
      { id: 'humanas', label: 'Ciências Humanas' },
    ],
  },
];

function fromProfile(profile: StudyProfileView | undefined): Respostas {
  if (!profile) return {};
  return {
    vestibular: profile.targetExam ?? undefined,
    prova: profile.examHorizon ?? undefined,
    tempo: profile.dailyStudyMinutes?.toString(),
    dificuldade: profile.hardestArea ?? undefined,
  };
}

export function OnboardingScreen() {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Onboarding userId={session.userId} />;
}

function Onboarding({ userId }: { userId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const profile = useStudyProfile(userId);
  const [indice, setIndice] = useState(0);
  const [escolhas, setEscolhas] = useState<Respostas>({});
  const [salvando, setSalvando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const pergunta = perguntas[indice];
  // O que o aluno tocou agora vale mais que o que já estava no perfil.
  const respostas = { ...fromProfile(profile.data), ...escolhas };
  const escolhida = respostas[pergunta.id];
  const ultima = indice === perguntas.length - 1;

  const sair = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const salvar = async () => {
    setSalvando(true);
    setFalhou(false);
    try {
      const delivery = await saveStudyProfile(queryClient, userId, {
        targetExam: respostas.vestibular as ExamId,
        examHorizon: respostas.prova as ExamHorizon,
        dailyStudyMinutes: Number(respostas.tempo) as DailyStudyMinutes,
        hardestArea: respostas.dificuldade as StudyArea,
      });
      if (delivery !== 'failed') return sair();
    } catch {
      // Sem conseguir gravar no aparelho, o aluno tenta de novo.
    }
    setSalvando(false);
    setFalhou(true);
  };

  const avancar = () => {
    if (ultima) void salvar();
    else setIndice((value) => value + 1);
  };

  return (
    <Screen
      gap={0}
      header={
        <ScreenHeader
          title={`Pergunta ${indice + 1} de ${perguntas.length}`}
          onBack={indice === 0 ? undefined : () => setIndice((value) => value - 1)}
        />
      }
      footer={
        <Button
          variant="accent"
          label={ultima ? 'Salvar respostas' : 'Continuar'}
          disabled={!escolhida}
          loading={salvando}
          onPress={avancar}
        />
      }>
      <ProgressBar value={(indice + (escolhida ? 1 : 0)) / perguntas.length} label="Progresso do questionário" />
      <AppText variant="screenTitle" style={styles.title}>
        {pergunta.titulo}
      </AppText>
      <AppText tone="muted" style={styles.help}>
        {pergunta.ajuda}
      </AppText>
      <View style={styles.options}>
        {pergunta.opcoes.map((opcao) => {
          const selecionada = escolhida === opcao.id;
          return (
            <Pressable
              key={opcao.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selecionada }}
              accessibilityLabel={opcao.label}
              onPress={() => setEscolhas((current) => ({ ...current, [pergunta.id]: opcao.id }))}>
              <Card padding={14} style={selecionada ? styles.selected : undefined}>
                <View style={styles.optionRow}>
                  <View style={[styles.radio, selecionada && styles.radioOn]}>{selecionada ? <View style={styles.dot} /> : null}</View>
                  <AppText variant="bodyStrong" style={styles.flex}>
                    {opcao.label}
                  </AppText>
                  {opcao.cor ? <View style={[styles.swatch, { backgroundColor: opcao.cor }]} /> : null}
                </View>
              </Card>
            </Pressable>
          );
        })}
      </View>
      {falhou ? <Banner tone="error" announce message="Não foi possível salvar suas respostas. Tente de novo." /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, lineHeight: 28, marginTop: 24, marginBottom: 6 },
  help: { marginBottom: 20 },
  options: { gap: 10, marginBottom: 16 },
  selected: { borderColor: Colors.primary, borderWidth: 2 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: Colors.primary },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  swatch: { width: 14, height: 14, borderRadius: Radius.sm },
});
