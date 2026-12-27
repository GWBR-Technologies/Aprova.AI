import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { Colors, Fonts } from '@/constants/theme';

export type ChartPoint = { label: string; value: number };

export type LineChartProps = { points: readonly ChartPoint[]; min: number; max: number; accessibilityLabel: string };

const WIDTH = 340;
const HEIGHT = 150;
const LEFT = 24;
const RIGHT = WIDTH - 24;
const TOP = 28;
const BOTTOM = 112;

// Só deve ser renderizado com 2 ou mais pontos.
export function LineChart({ points, min, max, accessibilityLabel }: LineChartProps) {
  const step = points.length > 1 ? (RIGHT - LEFT) / (points.length - 1) : 0;
  const coords = points.map((point, index) => ({
    x: LEFT + step * index,
    y: BOTTOM - ((point.value - min) / (max - min)) * (BOTTOM - TOP),
    ...point,
  }));
  const path = coords.map((c, index) => `${index === 0 ? 'M' : 'L'}${c.x},${c.y}`).join(' ');
  const last = coords.length - 1;

  return (
    <Svg width="100%" height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} accessibilityLabel={accessibilityLabel} accessibilityRole="image">
      <Line x1={0} y1={BOTTOM + 14} x2={WIDTH} y2={BOTTOM + 14} stroke={Colors.border} strokeWidth={1} />
      <Path d={path} stroke={Colors.primary} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {coords.map((c, index) => (
        <Circle key={c.label} cx={c.x} cy={c.y} r={index === last ? 5.5 : 4.5} fill={index === last ? Colors.accent : Colors.primary} />
      ))}
      {coords.map((c, index) => (
        <SvgText key={`v-${c.label}`} x={c.x} y={c.y - 11} fontSize={11} fontFamily={Fonts.bold} textAnchor="middle" fill={index === last ? Colors.primary : Colors.inkMuted}>
          {String(c.value)}
        </SvgText>
      ))}
      {coords.map((c) => (
        <SvgText key={`l-${c.label}`} x={c.x} y={HEIGHT - 4} fontSize={11} fontFamily={Fonts.medium} textAnchor="middle" fill={Colors.inkMuted}>
          {c.label}
        </SvgText>
      ))}
    </Svg>
  );
}
