import { Book, Pause, Play } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Ring } from '@/components/Ring';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, Elevation, MinTouchTarget, Spacing } from '@/constants/theme';
import { formatClock, useCountdown, useStopwatch } from '@/hooks/use-countdown';
import { estatisticasFlowtime } from '@/mocks/foco';

type Fase = 'foco' | 'pausa';

const noop = () => undefined;

// Sem tempo fixo: o foco conta para cima e a pausa sugerida é 1/5 do tempo focado (DESIGN.md §14).
export function FlowtimeScreen({ preview = false }: { preview?: boolean }) {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>('foco');
  const [pausaSeg, setPausaSeg] = useState(0);
  const foco = useStopwatch();
  const pausa = useCountdown(pausaSeg, noop);
  const sugerida = Math.floor(foco.elapsed / 5);

  const descansar = () => {
    foco.setRunning(false);
    setPausaSeg(sugerida);
    pausa.restart();
    setFase('pausa');
    pausa.setRunning(true);
  };

  const voltar = () => {
    pausa.setRunning(false);
    foco.reset();
    setFase('foco');
  };

  return (
    <Screen gap={0} header={<ScreenHeader title="Flowtime" />} contentStyle={styles.body}>
      {preview ? (
      <Card padding={Spacing.two} onPress={() => router.navigate('/estudo')} accessibilityLabel="Estudando Química. Trocar" style={styles.materiaCard}>
        <View style={styles.materia}>
          <Book size={15} color={Colors.primary} strokeWidth={1.8} />
          <AppText variant="label" style={styles.flex}>
            Estudando: Química
          </AppText>
          <AppText variant="tiny" tone="primary">
            Trocar
          </AppText>
        </View>
      </Card>
      ) : null}

      <View style={styles.center}>
        {fase === 'foco' ? (
          <>
            <Chip centered label={foco.running ? 'Foco em andamento' : 'Pronto para começar'} tone="success" />
            <View style={styles.clock}>
              <AppText variant="timer" style={styles.big}>
                {formatClock(foco.elapsed)}
              </AppText>
              <AppText variant="caption" tone="muted">
                sem tempo fixo: pare quando sentir que é a hora
              </AppText>
            </View>
            <Svg width={220} height={46} viewBox="0 0 220 46" accessibilityElementsHidden>
              <Path d="M2 30 Q 20 8, 38 26 T 74 24 T 110 30 T 146 20 T 182 28 T 218 22" stroke={Colors.success} strokeWidth={2.5} strokeLinecap="round" fill="none" />
            </Svg>
            <Card padding={14} style={styles.suggest}>
              <View style={styles.suggestRow}>
                <AppText variant="caption" tone="muted">
                  Pausa sugerida quando parar
                </AppText>
                <AppText variant="bodyStrong" tone="accent" style={styles.tabular}>
                  ~{formatClock(sugerida)}
                </AppText>
              </View>
              <AppText variant="tiny" tone="muted">
                Calculada como 1/5 do tempo de foco até agora
              </AppText>
            </Card>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={foco.running ? 'Pausar foco' : 'Iniciar foco'} onPress={foco.toggle} style={[styles.play, Elevation.floating]}>
                {foco.running ? (
                  <Pause size={24} color={Colors.onPrimary} fill={Colors.onPrimary} />
                ) : (
                  <Play size={24} color={Colors.onPrimary} fill={Colors.onPrimary} />
                )}
              </Pressable>
              <View style={styles.finish}>
                <Button label="Terminar e descansar" variant="primary" disabled={foco.elapsed === 0} onPress={descansar} />
              </View>
            </View>
          </>
        ) : (
          <>
            <Chip centered label="Pausa sugerida" tone="primary" />
            <Ring size={220} stroke={12} progress={pausaSeg === 0 ? 1 : 1 - pausa.remaining / pausaSeg} color={Colors.accent}>
              <AppText variant="timer" style={styles.mid}>
                {formatClock(pausa.remaining)}
              </AppText>
              <AppText variant="caption" tone="muted">
                de {formatClock(pausaSeg)}
              </AppText>
            </Ring>
            <AppText variant="caption" tone="muted" align="center" style={styles.about}>
              Calculada a partir dos {formatClock(foco.elapsed)} de foco desta sessão.
            </AppText>
            <Button label="Voltar ao foco" variant="accent" onPress={voltar} />
          </>
        )}
      </View>

      {preview ? (
      <View style={styles.stats}>
        <View style={styles.stat}>
          <AppText variant="bodyStrong">{estatisticasFlowtime.sessoes}</AppText>
          <AppText variant="tiny" tone="muted">
            sessões hoje
          </AppText>
        </View>
        <View style={styles.stat}>
          <AppText variant="bodyStrong">{estatisticasFlowtime.foco}</AppText>
          <AppText variant="tiny" tone="muted">
            foco hoje
          </AppText>
        </View>
        <View style={styles.stat}>
          <AppText variant="bodyStrong">{estatisticasFlowtime.maior}</AppText>
          <AppText variant="tiny" tone="muted">
            maior sessão
          </AppText>
        </View>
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
  materiaCard: { minHeight: MinTouchTarget, justifyContent: 'center' },
  materia: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 18, paddingVertical: Spacing.three },
  clock: { alignItems: 'center', gap: 6 },
  big: { fontSize: 56 },
  mid: { fontSize: 44 },
  tabular: { fontVariant: ['tabular-nums'] },
  suggest: { alignSelf: 'stretch', gap: 4 },
  suggestRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actions: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 14 },
  play: { width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.successText, alignItems: 'center', justifyContent: 'center', shadowColor: Colors.successText },
  finish: { flex: 1 },
  about: { maxWidth: 260 },
  stats: { flexDirection: 'row', justifyContent: 'center', gap: 28, paddingTop: 14, borderTopWidth: 1, borderTopColor: Colors.border },
  stat: { alignItems: 'center' },
});
