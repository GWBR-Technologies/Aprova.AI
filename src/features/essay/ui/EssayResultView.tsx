import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { EssayComment, EssayResult, EssayZeroReason } from '@contracts/queries/essay-result';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Card } from '@/components/Card';
import { ProgressBar } from '@/components/ProgressBar';
import { Ring } from '@/components/Ring';
import { Flame, TriangleAlert } from '@/components/icons';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useLargeText } from '@/hooks/use-large-text';

import { excerpt } from './essay-excerpt';

const EXAM_OF: Record<EssayResult['rubric']['id'], string> = { enem: 'do Enem', fuvest: 'da Fuvest' };

/** Nível 160 de 200: a partir daqui o critério aparece como forte. */
const STRONG_RATIO = 0.8;

const ZERO_REASONS: Record<EssayZeroReason, string> = {
  TOO_SHORT: 'Textos com até 7 linhas recebem nota zero. Esta correção não foi descontada do seu mês.',
  OFF_TOPIC: 'A redação fugiu totalmente do tema.',
  WRONG_GENRE: 'O texto não é do tipo pedido na proposta.',
  FOREIGN_LANGUAGE: 'O texto está todo, ou em grande parte, em outra língua.',
  ANNULLED: 'O texto tem ofensas ou outro trecho que anula a redação de propósito.',
  DISCONNECTED_PART: 'Há uma parte do texto desligada do tema de propósito.',
  COPY: 'O texto é uma cópia, sem produção própria.',
};

export type EssayResultViewProps = {
  result: EssayResult;
  /** Texto lido da folha, com os erros do aluno. */
  transcript: string | null;
  themeTitle: string | null;
  /** Complemento do quadro da nota. */
  chip?: ReactNode;
};

export function EssayResultView({ result, transcript, themeTitle, chip }: EssayResultViewProps) {
  const large = useLargeText();
  const nameOf = (id: string | null) => result.criteria.find((criterion) => criterion.id === id)?.name;
  const strongest = nameOf(result.strongestCriterionId);
  const weakest = nameOf(result.weakestCriterionId);

  return (
    <View>
      <Card tone="primary" padding={20} style={styles.hero}>
        {themeTitle ? (
          <AppText variant="caption" color={Colors.onPrimaryMuted} align="center">
            {themeTitle}
          </AppText>
        ) : null}
        {result.total !== null && result.maxTotal !== null ? (
          <View
            style={styles.center}
            accessible
            accessibilityLabel={`Nota estimada: ${result.total} de ${result.maxTotal}`}
          >
            <Ring size={148} stroke={12} progress={result.total / result.maxTotal} trackColor={Colors.onPrimaryTrack}>
              <AppText variant="display" color={Colors.onPrimary}>
                {result.total}
              </AppText>
              <AppText variant="tiny" color={Colors.onPrimaryMuted}>
                de {result.maxTotal}
              </AppText>
            </Ring>
          </View>
        ) : (
          <AppText color={Colors.onPrimary} align="center">
            Notas por critério, abaixo.
          </AppText>
        )}
        {chip ? <View style={styles.center}>{chip}</View> : null}
      </Card>
      <View style={styles.warnings}>
        <AppText variant="tiny" tone="muted" align="center">
          Nota estimada por IA com base nos critérios {EXAM_OF[result.rubric.id]}. Não é a nota oficial da prova.
        </AppText>
        <AppText variant="tiny" tone="muted" align="center">
          A IA pode errar, inclusive ao ler a sua letra. Confira a transcrição.
        </AppText>
      </View>

      {result.zeroReason ? <Banner tone="warning" message={`Nota zero. ${ZERO_REASONS[result.zeroReason]}`} /> : null}

      {strongest || weakest ? (
        <View style={[styles.pair, large && styles.stacked]}>
          {strongest ? (
            <Card padding={12} style={large ? undefined : styles.flex}>
              <Flame size={18} color={Colors.success} strokeWidth={1.8} />
              <AppText variant="label">Ponto forte</AppText>
              <AppText variant="caption" tone="muted">
                {strongest}
              </AppText>
            </Card>
          ) : null}
          {weakest ? (
            <Card padding={12} style={large ? undefined : styles.flex}>
              <TriangleAlert size={18} color={Colors.warning} strokeWidth={1.8} />
              <AppText variant="label">A melhorar</AppText>
              <AppText variant="caption" tone="muted">
                {weakest}
              </AppText>
            </Card>
          ) : null}
        </View>
      ) : null}

      <AppText variant="subsection" style={styles.section}>
        Por competência
      </AppText>
      <View style={styles.list}>
        {result.criteria.map((criterion) => {
          const ratio = criterion.score / criterion.maxScore;
          const color = ratio >= STRONG_RATIO ? Colors.successText : Colors.warningText;
          return (
            <View
              key={criterion.id}
              accessible
              accessibilityLabel={`${criterion.id}, ${criterion.name}: ${criterion.score} de ${criterion.maxScore}`}
            >
              <View style={styles.criterionHead}>
                <AppText variant="caption" style={styles.flex}>
                  {criterion.id} · {criterion.name}
                </AppText>
                <AppText variant="label" color={color}>
                  {criterion.score}/{criterion.maxScore}
                </AppText>
              </View>
              <ProgressBar value={ratio} color={color} height={7} />
            </View>
          );
        })}
      </View>

      {result.comments.length > 0 ? (
        <>
          <AppText variant="subsection" style={styles.section}>
            Comentários no texto
          </AppText>
          <View style={styles.list}>
            {result.comments.map((comment, index) => (
              <Comment key={index} comment={comment} name={nameOf(comment.criterionId)} transcript={transcript} />
            ))}
          </View>
        </>
      ) : null}

      {transcript ? (
        <>
          <AppText variant="subsection" style={styles.section}>
            Texto lido da sua folha
          </AppText>
          <Card>
            <AppText selectable>{transcript}</AppText>
          </Card>
        </>
      ) : null}
    </View>
  );
}

function Comment({ comment, name, transcript }: { comment: EssayComment; name?: string; transcript: string | null }) {
  const quote = excerpt(transcript, comment.start, comment.end);
  return (
    <Card padding={14}>
      <View style={styles.commentHead}>
        <View style={styles.badge}>
          <AppText variant="tag" color={Colors.primary}>
            {comment.criterionId}
          </AppText>
        </View>
        {name ? (
          <AppText variant="label" tone="muted" style={styles.flex}>
            {name}
          </AppText>
        ) : null}
      </View>
      {quote ? (
        <AppText variant="body" style={styles.quote}>
          {quote.before}
          <AppText variant="bodyStrong" style={styles.mark}>
            {quote.mark}
          </AppText>
          {quote.after}
        </AppText>
      ) : null}
      <AppText variant="caption" tone="muted">
        {comment.text}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: 14 },
  center: { alignItems: 'center' },
  warnings: { marginTop: Spacing.two, marginBottom: 20, gap: Spacing.one },
  pair: { flexDirection: 'row', gap: 10, alignItems: 'stretch', marginTop: Spacing.two },
  stacked: { flexDirection: 'column' },
  section: { marginTop: 24, marginBottom: 10 },
  list: { gap: 10 },
  criterionHead: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two, marginBottom: 5 },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  badge: {
    minWidth: 26,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: Colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quote: { marginBottom: 8 },
  mark: { backgroundColor: Colors.highlight, borderRadius: Radius.sm / 2 },
});
