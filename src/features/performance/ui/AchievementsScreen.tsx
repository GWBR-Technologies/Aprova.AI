import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ProgressBar } from '@/components/ProgressBar';
import { Ring } from '@/components/Ring';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StatBox } from '@/components/StatBox';
import { Award, Book, CircleCheck, FileText, Flame, Share2, Star, type LucideIcon } from '@/components/icons';
import { Colors, Radius } from '@/constants/theme';
import { badges, desafioSemana, type Badge } from '@/mocks/conquistas';
import { semana, usuario } from '@/mocks/usuario';

const icones: Record<Badge['icone'], LucideIcon> = { book: Book, flame: Flame, file: FileText, award: Award, star: Star, check: CircleCheck };

// Sem ranking nem leaderboard (DESIGN.md §11.2).
export function AchievementsScreen() {
  const router = useRouter();
  const faltamXp = usuario.xpProximoNivel - usuario.xp;

  return (
    <Screen gap={0} header={<ScreenHeader title="Conquistas" icon={Award} />}>
      <View style={styles.level}>
        <View style={styles.levelIcon}>
          <Award size={30} color={Colors.accent} strokeWidth={1.8} />
        </View>
        <AppText variant="subsection" style={styles.levelTitle}>
          Nível {usuario.nivel} · {usuario.nivelNome}
        </AppText>
        <AppText variant="caption" tone="muted">
          {usuario.xp} / {usuario.xpProximoNivel} XP para o Nível {usuario.nivel + 1}
        </AppText>
        <View style={styles.levelBar} accessibilityLabel={`Faltam ${faltamXp} XP`}>
          <ProgressBar value={usuario.xp / usuario.xpProximoNivel} color={Colors.accent} />
        </View>
      </View>

      <Card tone="primary" padding={18}>
        <View style={styles.streakHead}>
          <Flame size={24} color={Colors.accent} fill={Colors.accent} strokeWidth={1.8} />
          <View>
            <AppText variant="number" color={Colors.onPrimary}>
              {usuario.streakDias} dias seguidos
            </AppText>
            <AppText variant="tiny" color={Colors.onPrimaryMuted}>
              Recorde pessoal: {usuario.recordeDias} dias
            </AppText>
          </View>
        </View>
        <View style={styles.week}>
          {semana.rotulos.map((rotulo, index) => {
            const feito = semana.concluidos[index];
            const hoje = index === semana.hojeIndex;
            return (
              <View key={`${rotulo}-${index}`} style={styles.dayCol} accessible accessibilityLabel={`${rotulo}, ${feito ? 'estudou' : hoje ? 'hoje' : 'sem estudo'}`}>
                <AppText variant="tiny" color={Colors.onPrimaryMuted}>
                  {rotulo}
                </AppText>
                <View style={[styles.dot, feito && styles.dotDone, hoje && !feito && styles.dotToday]} />
              </View>
            );
          })}
        </View>
      </Card>

      <View style={styles.share}>
        <Button label="Compartilhar com amigos" variant="accent" icon={Share2} onPress={() => router.push('/compartilhar')} />
      </View>

      <Card padding={16}>
        <View style={styles.goal}>
          <Ring size={64} stroke={8} progress={usuario.xpHoje / usuario.metaDiariaXp}>
            <Flame size={22} color={Colors.accent} fill={Colors.accent} strokeWidth={1.8} />
          </Ring>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Meta diária</AppText>
            <AppText variant="caption" tone="muted">
              {usuario.xpHoje} de {usuario.metaDiariaXp} XP hoje, faltam {usuario.metaDiariaXp - usuario.xpHoje}
            </AppText>
          </View>
        </View>
      </Card>

      <Card padding={16} style={styles.quest}>
        <View style={styles.questHead}>
          <AppText variant="label">Desafio da semana</AppText>
          <AppText variant="tiny" tone="muted">
            {desafioSemana.termina}
          </AppText>
        </View>
        <AppText style={styles.questTitle}>{desafioSemana.titulo}</AppText>
        <ProgressBar value={desafioSemana.feito / desafioSemana.meta} label="Progresso do desafio da semana" />
        <View style={styles.questFoot}>
          <AppText variant="caption" tone="muted">
            {desafioSemana.feito} / {desafioSemana.meta} questões
          </AppText>
          <AppText variant="label" color={Colors.accentText}>
            Recompensa: +{desafioSemana.recompensaXp} XP
          </AppText>
        </View>
      </Card>

      <View style={styles.stats}>
        <StatBox value={usuario.questoesTotais.toLocaleString('pt-BR')} label="questões totais" />
        <StatBox value={`${usuario.horasEstudadas}h`} label="tempo estudado" />
        <StatBox value={usuario.melhorMateria} label="melhor matéria" />
      </View>

      <AppText variant="subsection" style={styles.section}>
        Badges
      </AppText>
      <View style={styles.grid}>
        {badges.map((badge) => {
          const Icone = icones[badge.icone];
          return (
            <View
              key={badge.id}
              style={[styles.badge, !badge.liberada && styles.badgeLocked]}
              accessible
              accessibilityLabel={`${badge.nome}, ${badge.liberada ? 'conquistada' : 'bloqueada'}${badge.premium ? ', exclusiva Premium' : ''}`}>
              <View style={[styles.badgeIcon, { backgroundColor: badge.liberada ? Colors.primaryTint : Colors.neutralTint }]}>
                <Icone size={18} color={badge.liberada ? Colors.primary : Colors.inkMuted} strokeWidth={1.7} />
              </View>
              <AppText variant="tiny" color={Colors.ink} align="center">
                {badge.nome}
              </AppText>
              {badge.premium ? (
                <AppText variant="tag" color={Colors.accentText}>
                  PREMIUM
                </AppText>
              ) : null}
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  level: { alignItems: 'center', marginBottom: 22 },
  levelIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  levelTitle: { fontSize: 18, lineHeight: 24 },
  levelBar: { alignSelf: 'stretch', marginHorizontal: 32, marginTop: 10 },
  streakHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { flex: 1, alignItems: 'center', gap: 6 },
  dot: { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.onPrimaryOverlay },
  dotDone: { backgroundColor: Colors.onPrimary },
  dotToday: { backgroundColor: 'transparent', borderWidth: 2, borderColor: Colors.accent },
  share: { marginVertical: 14 },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  quest: { marginTop: 14 },
  questHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  questTitle: { marginVertical: 8 },
  questFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 14 },
  section: { marginTop: 24, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { width: '31%', flexGrow: 1, alignItems: 'center', gap: 6, paddingVertical: 14, paddingHorizontal: 6, backgroundColor: Colors.surfaceRaised, borderRadius: Radius.lg - 2, borderWidth: 1, borderColor: Colors.border },
  badgeLocked: { opacity: 0.55 },
  badgeIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
