import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { IconButton } from '@/components/IconButton';
import { IconChip } from '@/components/IconChip';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ChartLine, ChevronRight, Clock, FileText, Flame, Target, User } from '@/components/icons';
import { Colors, MinTouchTarget, Radius } from '@/constants/theme';
import { diaDeHojeIndex, diasDaSemana, materiaFraca, materiaForte, proximasAtividades, type Desempenho } from '@/mocks/home';
import { semana, usuario } from '@/mocks/usuario';

function saudacao() {
  const hora = new Date().getHours();
  if (hora < 12) return 'Bom dia';
  if (hora < 18) return 'Boa tarde';
  return 'Boa noite';
}

function Desempenhos({ titulo, dados, cor, onPress }: { titulo: string; dados: Desempenho; cor: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} accessibilityLabel={`${titulo}: ${dados.materia}, ${dados.acerto}% de acerto`} style={styles.flex}>
      <AppText variant="tiny" tone="muted">
        {titulo}
      </AppText>
      <AppText variant="subsection" style={styles.materia}>
        {dados.materia}
      </AppText>
      <ProgressBar value={dados.acerto / 100} color={cor} height={6} />
      <AppText variant="tiny" tone="muted" style={styles.acerto}>
        {dados.acerto}% de acerto
      </AppText>
    </Card>
  );
}

export function HomeScreen({ preview = false }: { preview?: boolean }) {
  return preview ? <HomePreview /> : <HomeWithoutData />;
}

function FocusCard() {
  const router = useRouter();
  return (
    <Card onPress={() => router.push('/metodos-estudo')} accessibilityLabel="Iniciar sessão de foco" padding={13}>
      <View style={styles.rowCenter}>
        <IconChip icon={Clock} size={38} background={Colors.accentTint} color={Colors.accent} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong">Iniciar sessão de foco</AppText>
          <AppText variant="caption" tone="muted">
            Pomodoro, 52/17 ou Flowtime
          </AppText>
        </View>
        <ChevronRight size={16} color={Colors.inkMuted} />
      </View>
    </Card>
  );
}

// O Início só leva ao que já funciona.
function HomeWithoutData() {
  const router = useRouter();
  return (
    <Screen>
      <View style={styles.greetingRow}>
        <AppText variant="section" style={styles.flex}>
          {saudacao()}
        </AppText>
        <IconButton icon={User} accessibilityLabel="Abrir perfil" onPress={() => router.navigate('/perfil')} />
      </View>
      <FocusCard />
      <Card onPress={() => router.navigate('/redacao')} accessibilityLabel="Abrir redação" padding={13}>
        <View style={styles.rowCenter}>
          <IconChip icon={FileText} size={38} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Redação</AppText>
            <AppText variant="caption" tone="muted">
              Fotografe a sua redação e acompanhe a correção
            </AppText>
          </View>
          <ChevronRight size={16} color={Colors.inkMuted} />
        </View>
      </Card>
      <Card onPress={() => router.push('/desempenho')} accessibilityLabel="Abrir desempenho" padding={13}>
        <View style={styles.rowCenter}>
          <IconChip icon={ChartLine} size={38} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Desempenho</AppText>
            <AppText variant="caption" tone="muted">
              Acertos, simulados, redações e tempo de foco
            </AppText>
          </View>
          <ChevronRight size={16} color={Colors.inkMuted} />
        </View>
      </Card>
    </Screen>
  );
}

function HomePreview() {
  const router = useRouter();
  const faltam = usuario.objetivoNota - usuario.estimativaNota;

  return (
    <Screen gap={0} contentStyle={styles.content}>
      <View style={styles.greeting}>
        <View style={styles.flex}>
          <AppText variant="caption" tone="muted">
            {saudacao()},
          </AppText>
          <AppText variant="screenTitle" style={styles.name}>
            {usuario.nome}
          </AppText>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Abrir perfil" hitSlop={4} onPress={() => router.navigate('/perfil')} style={styles.avatar}>
          <AppText variant="bodyStrong" color={Colors.onPrimary}>
            AS
          </AppText>
        </Pressable>
      </View>

      <Card tone="primary" padding={18} onPress={() => router.push('/conquistas')} accessibilityLabel={`${usuario.streakDias} dias seguidos. Abrir conquistas`}>
        <View style={styles.streakHead}>
          <Flame size={22} color={Colors.accent} fill={Colors.accent} strokeWidth={1.8} />
          <View>
            <AppText variant="subsection" color={Colors.onPrimary} style={styles.streakTitle}>
              {usuario.streakDias} dias seguidos
            </AppText>
            <AppText variant="tiny" color={Colors.onPrimaryMuted}>
              Continue hoje para manter a sequência
            </AppText>
          </View>
        </View>
        <View style={styles.weekRow}>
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

      <View style={styles.focusCard}>
        <FocusCard />
      </View>

      <AppText variant="subsection" style={styles.section}>
        Seu desempenho
      </AppText>
      <View style={styles.pair}>
        <Desempenhos titulo="Matéria mais forte" dados={materiaForte} cor={Colors.success} onPress={() => router.navigate('/estudo')} />
        <Desempenhos titulo="Matéria mais fraca" dados={materiaFraca} cor={Colors.warning} onPress={() => router.navigate('/estudo')} />
      </View>

      <Card onPress={() => router.push('/objetivo-nota')} accessibilityLabel={`Objetivo ${usuario.objetivoNota} no Enem, faltam ${faltam}`} padding={14} style={styles.goal}>
        <View style={styles.goalHead}>
          <Target size={15} color={Colors.primary} strokeWidth={1.8} />
          <AppText variant="label" style={styles.flex}>
            Objetivo: {usuario.objetivoNota} no Enem
          </AppText>
          <AppText variant="caption" tone="muted">
            faltam {faltam}
          </AppText>
        </View>
        <ProgressBar value={usuario.estimativaNota / usuario.objetivoNota} color={Colors.success} height={6} />
      </Card>

      <View style={styles.sectionRow}>
        <AppText variant="subsection">Próximas atividades</AppText>
        <Button size="sm" variant="tonal" label="Ver tudo" accessibilityLabel="Ver o cronograma" onPress={() => router.push('/cronograma')} />
      </View>
      <View style={styles.list}>
        {proximasAtividades.map((atividade) => (
          <Card key={atividade.id} padding={13} onPress={() => router.navigate(atividade.destino)} accessibilityLabel={`${atividade.titulo}, ${atividade.quando}`}>
            <View style={styles.rowCenter}>
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{atividade.titulo}</AppText>
                <AppText variant="caption" tone="muted">
                  {atividade.detalhe} · {atividade.quando}
                </AppText>
              </View>
              <ChevronRight size={16} color={Colors.inkMuted} />
            </View>
          </Card>
        ))}
      </View>

      <AppText variant="subsection" style={styles.section}>
        Calendário de estudo
      </AppText>
      <Card padding={12}>
        <View style={styles.calendar}>
          {diasDaSemana.map((dia, index) => {
            const hoje = index === diaDeHojeIndex;
            return (
              <View key={`${dia.rotulo}-${dia.numero}`} style={[styles.calDay, hoje && styles.calToday]} accessible accessibilityLabel={`Dia ${dia.numero}, ${dia.atividades} atividades`}>
                <AppText variant="tiny" color={hoje ? Colors.onPrimaryMuted : Colors.inkMuted}>
                  {dia.rotulo}
                </AppText>
                <AppText variant="bodyStrong" color={hoje ? Colors.onPrimary : Colors.ink}>
                  {dia.numero}
                </AppText>
                <View style={[styles.calDot, { backgroundColor: dia.atividades > 0 ? (hoje ? Colors.accent : Colors.primary) : 'transparent' }]} />
              </View>
            );
          })}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12 },
  flex: { flex: 1 },
  greeting: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  greetingRow: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 20, lineHeight: 26 },
  avatar: { width: MinTouchTarget, height: MinTouchTarget, borderRadius: Radius.pill, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  streakHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  streakTitle: { fontSize: 17, lineHeight: 22 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCol: { flex: 1, alignItems: 'center', gap: 6 },
  dot: { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.onPrimaryOverlay },
  dotDone: { backgroundColor: Colors.onPrimary },
  dotToday: { backgroundColor: 'transparent', borderWidth: 2, borderColor: Colors.accent },
  focusCard: { marginTop: 14 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { marginTop: 22, marginBottom: 10 },
  pair: { flexDirection: 'row', gap: 12 },
  materia: { marginTop: 2, marginBottom: 10 },
  acerto: { marginTop: 6 },
  goal: { marginTop: 14 },
  goalHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 },
  list: { gap: 10 },
  calendar: { flexDirection: 'row', justifyContent: 'space-between' },
  calDay: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: Radius.md },
  calToday: { backgroundColor: Colors.primary },
  calDot: { width: 6, height: 6, borderRadius: 3 },
});
