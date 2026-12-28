import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { ExamId, StudyArea } from '@contracts/queries/get-study-profile.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { FilterPills } from '@/components/FilterPills';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Book, ChevronRight } from '@/components/icons';
import { StudyAreaLabels } from '@/constants/study-areas';
import { Colors, Spacing, Vestibulares } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { useStudyProfile } from '@/core/study/profile';
import { useIsOnline } from '@/hooks/use-is-online';

import { useTopicList } from '../queries/use-practice.query';
import { useReviewQueue } from '../queries/use-progress.query';

const exams = (Object.keys(Vestibulares) as ExamId[]).map((id) => ({ id, label: Vestibulares[id].label }));
const areas = [
  { id: 'todas' as const, label: 'Todas' },
  ...(Object.keys(StudyAreaLabels) as StudyArea[]).map((id) => ({ id, label: StudyAreaLabels[id] })),
];

const header = <ScreenHeader title="Estudo" icon={Book} leading="none" />;

/** `preview` acrescenta as telas que ainda só têm dados de exemplo. */
export function StudyScreen({ preview = false }: { preview?: boolean }) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Study userId={session.userId} preview={preview} />;
}

function Study({ userId, preview }: { userId: string; preview: boolean }) {
  const router = useRouter();
  const profile = useStudyProfile(userId);
  const [chosenExam, setExam] = useState<ExamId | null>(null);
  const [area, setArea] = useState<'todas' | StudyArea>('todas');
  // O vestibular do perfil é só o filtro inicial: o aluno pode treinar outro.
  const exam = chosenExam ?? profile.data?.targetExam ?? 'enem';
  const topics = useTopicList(exam);
  const online = useIsOnline();
  const due = useReviewQueue(userId).items?.filter((item) => online || !item.requiresConnection).length;
  const dueText =
    due === undefined ? 'Carregando' : due === 0 ? 'Nada para revisar hoje' : `${due} para revisar hoje`;
  // Sem conexão, some o tema em que todas as questões têm imagem.
  const visible = topics.data?.filter((topic) => online || topic.total > topic.requiringConnection);
  const hidden = topics.data && visible && visible.length < topics.data.length;
  const areaParam = area === 'todas' ? '' : `&area=${area}`;

  return (
    <Screen header={header}>
      <FilterPills options={exams} value={exam} onChange={setExam} />
      <AppText variant="subsection">Treinar questões</AppText>
      <AppText variant="caption" tone="muted">
        Questões de provas anteriores, com o gabarito oficial.
      </AppText>
      <FilterPills options={areas} value={area} onChange={setArea} />
      <Button label="Começar o treino" variant="accent" onPress={() => router.push(`/treino?exam=${exam}${areaParam}`)} />

      <Card onPress={() => router.push('/fila-revisao')} accessibilityLabel={`Revisão de erros. ${dueText}`}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Revisão de erros</AppText>
            <AppText variant="caption" tone="muted">
              {dueText}
            </AppText>
          </View>
          <ChevronRight size={16} color={Colors.inkMuted} />
        </View>
      </Card>

      <AppText variant="subsection">Por tema</AppText>
      {topics.isError ? (
        <Banner tone="error" announce message="Não foi possível ler os temas guardados no aparelho.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void topics.refetch()} />
        </Banner>
      ) : visible ? (
        topics.data?.length === 0 ? (
          <AppText tone="muted">Ainda não há questões separadas por tema neste vestibular.</AppText>
        ) : (
          <View style={styles.list}>
            {hidden ? <OfflineNotice message="Alguns temas precisam de internet e estão escondidos." /> : null}
            {visible.map((topic) => (
              <Card
                key={topic.topicId}
                onPress={() => router.push(`/treino?exam=${exam}&topicId=${topic.topicId}`)}
                accessibilityLabel={`${topic.name}, ${topic.subject}`}
              >
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <AppText variant="bodyStrong">{topic.name}</AppText>
                    <AppText variant="caption" tone="muted">
                      {topic.subject}
                    </AppText>
                  </View>
                  <ChevronRight size={16} color={Colors.inkMuted} />
                </View>
              </Card>
            ))}
          </View>
        )
      ) : (
        <ActivityIndicator accessibilityLabel="Carregando os temas" />
      )}

      {preview ? (
        <Button label="Revisão (exemplo)" variant="outline" onPress={() => router.push('/revisao-conteudo')} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
