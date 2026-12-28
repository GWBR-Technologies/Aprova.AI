import { StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { Chip } from '@/components/Chip';
import { Check } from '@/components/icons';
import { Colors, Elevation } from '@/constants/theme';

type Props = { titulo: string; xp: number; streak: number };

const rays = [0, 45, 90, 135, 180, 225, 270, 315];

// Feedback de acerto (DESIGN.md §11.3): contido na faixa inferior, nunca cobre o enunciado.
export function Celebration({ titulo, xp, streak }: Props) {
  return (
    <View style={styles.wrap} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${titulo}. Mais ${xp} XP. Sequência de ${streak} dias.`}>
      <View style={[styles.confetti, { top: 6, left: 26, backgroundColor: Colors.accent }]} />
      <View style={[styles.confetti, { top: 12, right: 36, width: 6, height: 6, backgroundColor: Colors.primary }]} />
      <View style={[styles.confetti, { top: 2, right: 86, width: 5, height: 5, backgroundColor: Colors.success }]} />
      <View style={[styles.confetti, { top: 24, left: 74, width: 5, height: 5, backgroundColor: Colors.confettiGold }]} />

      <View style={styles.burst}>
        <Svg width={64} height={64} viewBox="0 0 64 64" style={StyleSheet.absoluteFill}>
          {rays.map((angle) => {
            const rad = (angle * Math.PI) / 180;
            return (
              <Line
                key={angle}
                x1={32 + Math.cos(rad) * 25}
                y1={32 + Math.sin(rad) * 25}
                x2={32 + Math.cos(rad) * 31}
                y2={32 + Math.sin(rad) * 31}
                stroke={Colors.success}
                strokeWidth={2.2}
                strokeLinecap="round"
                opacity={0.5}
              />
            );
          })}
        </Svg>
        <View style={[styles.circle, Elevation.floating, { shadowColor: Colors.success }]}>
          <Check size={24} color={Colors.onPrimary} strokeWidth={3} />
        </View>
      </View>

      <AppText variant="subsection" color={Colors.successText} align="center" style={styles.title}>
        {titulo}
      </AppText>
      <View style={styles.chips}>
        <Chip label={`+${xp} XP`} color={Colors.successText} background={Colors.surfaceRaised} />
        <Chip label={`Sequência: dia ${streak}`} color={Colors.accentText} background={Colors.surfaceRaised} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingTop: 8, paddingBottom: 14, overflow: 'hidden' },
  confetti: { position: 'absolute', width: 8, height: 8, borderRadius: 4, opacity: 0.8 },
  burst: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  circle: { width: 46, height: 46, borderRadius: 23, backgroundColor: Colors.success, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, lineHeight: 25, marginBottom: 10 },
  chips: { flexDirection: 'row', gap: 8 },
});
