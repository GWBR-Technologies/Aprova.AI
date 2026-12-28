import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import type { StudyArea } from '@contracts/queries/get-study-profile.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { FilterPills } from '@/components/FilterPills';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { RotateCcw, X } from '@/components/icons';
import { StudyAreaLabels } from '@/constants/study-areas';
import { Colors, Radius, Spacing, Vestibulares } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { formatDayMonth } from '@/hooks/format-day-month';
import { useIsOnline } from '@/hooks/use-is-online';
import { useLargeText } from '@/hooks/use-large-text';

import { useReviewQueue, type ReviewItem } from '../queries/use-progress.query';

export type ReviewQueueScreenProps = {
  onClose: () => void;
  /** Começa a revisão pela questão escolhida, dentro da área filtrada. */
  onReview: (filter: { startId?: string; area?: StudyArea }) => void;
};

export function ReviewQueueScreen(props: ReviewQueueScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Queue userId={session.userId} {...props} />;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function Queue({ userId, onClose, onReview }: ReviewQueueScreenProps & { userId: string }) {
  const queue = useReviewQueue(userId);
  const online = useIsOnline();
  const [chosen, setArea] = useState<'todas' | StudyArea>('todas');

  const visible = queue.items?.filter((item) => online || !item.requiresConnection);
  const areas = (Object.keys(StudyAreaLabels) as StudyArea[]).filter((id) => visible?.some((item) => item.area === id));
  const area = chosen !== 'todas' && areas.includes(chosen) ? chosen : 'todas';
  const shown = visible?.filter((item) => area === 'todas' || item.area === area);
  const areaFilter = area === 'todas' ? undefined : area;

  return (
    <Screen
      header={<ScreenHeader title="Questões para revisar" icon={RotateCcw} onBack={onClose} />}
      footer={
        shown && shown.length > 0 ? (
          <Button label="Revisar agora" variant="accent" onPress={() => onReview({ area: areaFilter })} />
        ) : undefined
      }>
      {queue.isError ? (
        <Banner tone="error" announce message="Não foi possível ler a sua revisão neste aparelho.">
          <Button label="Tentar de novo" variant="outline" onPress={queue.retry} />
        </Banner>
      ) : !visible || !shown ? (
        <ActivityIndicator accessibilityLabel="Carregando a revisão" />
      ) : (
        <>
          {visible.length < (queue.items?.length ?? 0) ? (
            <OfflineNotice message="Algumas questões precisam de internet e estão escondidas." />
          ) : null}
          {areas.length > 1 ? (
            <FilterPills
              options={[
                { id: 'todas' as const, label: `Todas · ${visible.length}` },
                ...areas.map((id) => ({ id, label: StudyAreaLabels[id] })),
              ]}
              value={area}
              onChange={setArea}
            />
          ) : null}
          {queue.items?.length === 0 ? (
            <EmptyState icon={RotateCcw} title="Nada para revisar hoje" message="O que você errar volta aqui no dia de revisar." />
          ) : null}
          <View style={styles.list}>
            {shown.map((item) => (
              <Item key={item.questionId} item={item} onPress={() => onReview({ startId: item.questionId, area: areaFilter })} />
            ))}
          </View>
          {queue.later > 0 ? (
            <AppText variant="caption" tone="muted" align="center">
              {plural(queue.later, 'questão volta', 'questões voltam')} nos próximos dias.
            </AppText>
          ) : null}
          {queue.mastered > 0 ? (
            <AppText variant="caption" tone="muted" align="center">
              {plural(queue.mastered, 'questão saiu', 'questões saíram')} da fila com três acertos seguidos.
            </AppText>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function Item({ item, onPress }: { item: ReviewItem; onPress: () => void }) {
  const title = `${item.subject ?? StudyAreaLabels[item.area]} · Questão ${item.number}`;
  const detail = `${Vestibulares[item.exam].label} ${item.year} · errada em ${formatDayMonth(item.review.lastWrongAt)}`;
  const repeated = item.review.timesWrong > 1;
  const status = repeated ? 'ERROU DE NOVO' : 'PENDENTE';
  const large = useLargeText();
  const chip = <Chip label={status} tone={repeated ? 'accent' : 'neutral'} />;

  return (
    <Card padding={13} onPress={onPress} accessibilityLabel={`${title}, ${detail}, ${status.toLocaleLowerCase('pt-BR')}`}>
      <View style={styles.row}>
        <View style={styles.cross}>
          <X size={15} color={Colors.error} strokeWidth={2.4} />
        </View>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{title}</AppText>
          <AppText variant="caption" tone="muted">
            {detail}
          </AppText>
          {large ? chip : null}
        </View>
        {large ? null : chip}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cross: {
    width: 34,
    height: 34,
    borderRadius: Radius.md,
    backgroundColor: Colors.errorTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
