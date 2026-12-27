import { useRouter } from 'expo-router';
import { Book, Pause, Play, RotateCcw, Settings, SkipForward, type LucideIcon } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { Ring } from '@/components/Ring';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, Elevation, FocusOutline, MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useAnnouncement } from '@/hooks/use-announcement';
import { formatClock, useCountdown } from '@/hooks/use-countdown';

type Phase = 'foco' | 'pausaCurta' | 'pausaLonga';

export type FocusConfig = { focoMin: number; pausaCurtaMin: number; pausaLongaMin: number | null; sessoes: number };
export type FocusStat = { value: string; label: string; accent?: boolean };

export type FocusTimerProps = {
  title: string;
  description?: string;
  config: FocusConfig;
  color: string;
  /** Matéria em estudo e totais do dia: só existem na prévia, porque nada disso é salvo ainda. */
  materia?: string;
  stats?: readonly FocusStat[];
  showSettings?: boolean;
  unit: string;
};

const phaseLabel: Record<Phase, string> = { foco: 'Foco', pausaCurta: 'Pausa curta', pausaLonga: 'Pausa longa' };

function RoundButton({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
        styles.round,
        pressed && styles.pressed,
        focused && styles.focused,
      ]}
    >
      <Icon size={18} color={Colors.inkMuted} strokeWidth={1.8} />
    </Pressable>
  );
}

// Cronômetro de fases compartilhado por Pomodoro e 52/17.
export function FocusTimer({ title, description, config, color, materia, stats, showSettings, unit }: FocusTimerProps) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('foco');
  const [completed, setCompleted] = useState(0);
  const [changed, setChanged] = useState(false);

  const minutes =
    phase === 'foco' ? config.focoMin : phase === 'pausaCurta' ? config.pausaCurtaMin : (config.pausaLongaMin ?? config.pausaCurtaMin);
  const seconds = minutes * 60;

  const next = useCallback(() => {
    if (phase === 'foco') {
      const done = completed + 1;
      setCompleted(done);
      setPhase(config.pausaLongaMin !== null && done % config.sessoes === 0 ? 'pausaLonga' : 'pausaCurta');
    } else {
      if (phase === 'pausaLonga') setCompleted(0);
      setPhase('foco');
    }
    setChanged(true);
  }, [phase, completed, config.pausaLongaMin, config.sessoes]);

  const { remaining, running, toggle, reset, restart } = useCountdown(seconds, (again) => {
    next();
    again();
  });
  const skip = () => {
    next();
    restart();
  };

  useAnnouncement(changed ? `Agora: ${phaseLabel[phase]}` : null);

  const focusing = phase === 'foco';
  const longNext = config.pausaLongaMin !== null && (completed + 1) % config.sessoes === 0;
  const nextLabel = focusing ? (longNext ? 'pausa longa' : 'pausa curta') : 'foco';
  const playIcon = color === Colors.accent ? Colors.onAccent : Colors.onPrimary;

  return (
    <Screen
      gap={0}
      contentStyle={styles.body}
      header={
        <ScreenHeader
          title={title}
          right={
            showSettings ? (
              <IconButton
                icon={Settings}
                color={Colors.primary}
                accessibilityLabel="Configurar tempos"
                onPress={() => router.push('/pomodoro-config')}
              />
            ) : undefined
          }
        />
      }
    >
      {materia ? (
        <Card padding={Spacing.two} onPress={() => router.navigate('/estudo')} accessibilityLabel={`Estudando ${materia}. Trocar`} style={styles.materia}>
          <View style={styles.materiaRow}>
            <Book size={15} color={Colors.primary} strokeWidth={1.8} />
            <AppText variant="label" style={styles.flex}>
              Estudando: {materia}
            </AppText>
            <AppText variant="tiny" tone="primary">
              Trocar
            </AppText>
          </View>
        </Card>
      ) : null}

      <View style={styles.center}>
        <Chip centered label={phaseLabel[phase]} tone={focusing ? 'primary' : 'success'} />
        <Ring size={240} stroke={12} progress={1 - remaining / seconds} color={focusing ? color : Colors.success}>
          <AppText variant="timer" accessibilityLiveRegion="none">
            {formatClock(remaining)}
          </AppText>
          <AppText variant="caption" tone="muted">
            de {formatClock(seconds)}
          </AppText>
        </Ring>

        {description ? (
          <AppText variant="caption" tone="muted" align="center" style={styles.description}>
            {description}
          </AppText>
        ) : null}

        <View style={styles.dots} accessible accessibilityLabel={`${completed} de ${config.sessoes} ${unit} concluídos`}>
          {Array.from({ length: config.sessoes }, (_, index) => (
            <View key={index} style={[styles.dot, { backgroundColor: index < completed ? color : Colors.border }]} />
          ))}
        </View>
        <AppText variant="caption" tone="muted" align="center">
          {unit} {Math.min(completed + (focusing ? 1 : 0), config.sessoes)} de {config.sessoes} · próxima: {nextLabel}
        </AppText>

        <View style={styles.controls}>
          <RoundButton icon={RotateCcw} label="Reiniciar fase" onPress={reset} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={running ? 'Pausar' : 'Iniciar'}
            onPress={toggle}
            style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [
              styles.play,
              Elevation.floating,
              { backgroundColor: color, shadowColor: color },
              pressed && styles.pressed,
              focused && styles.focused,
            ]}
          >
            {running ? <Pause size={26} color={playIcon} fill={playIcon} /> : <Play size={26} color={playIcon} fill={playIcon} />}
          </Pressable>
          <RoundButton icon={SkipForward} label="Pular para a próxima fase" onPress={skip} />
        </View>
      </View>

      {stats ? (
        <View style={styles.stats}>
          {stats.map((stat) => (
            <View key={stat.label} style={styles.stat} accessible accessibilityLabel={`${stat.value} ${stat.label}`}>
              <AppText variant="bodyStrong" tone={stat.accent ? 'accent' : 'default'}>
                {stat.value}
              </AppText>
              <AppText variant="tiny" tone="muted">
                {stat.label}
              </AppText>
            </View>
          ))}
        </View>
      ) : (
        <AppText variant="tiny" tone="muted" align="center">
          As sessões ainda não são salvas.
        </AppText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flexGrow: 1 },
  materia: { minHeight: MinTouchTarget, justifyContent: 'center' },
  materiaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three, paddingVertical: Spacing.three },
  description: { maxWidth: 280 },
  dots: { flexDirection: 'row', gap: Spacing.two },
  dot: { width: 10, height: 10, borderRadius: Radius.pill },
  controls: { flexDirection: 'row', alignItems: 'center', gap: Spacing.four },
  round: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: Radius.pill,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: { width: 72, height: 72, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
  focused: FocusOutline,
  stats: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.four, paddingTop: Spacing.three, borderTopWidth: 1, borderTopColor: Colors.border },
  stat: { alignItems: 'center' },
});
