import { useRouter } from 'expo-router';
import { Clock } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, Radius } from '@/constants/theme';
import { usoRecente } from '@/mocks/foco';

// Cada método mostra a própria proporção foco/pausa, sem o padrão repetido de cards com ícone em chip (DESIGN.md §14).
function Proporcao({ foco, pausa, legendaFoco, legendaPausa }: { foco: number; pausa: number; legendaFoco: string; legendaPausa: string }) {
  const total = foco + pausa;
  return (
    <View>
      <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ flex: foco / total, backgroundColor: Colors.primary }} />
        <View style={{ flex: pausa / total, backgroundColor: Colors.accent }} />
      </View>
      <View style={styles.legend}>
        <AppText variant="tiny" tone="muted">
          {legendaFoco}
        </AppText>
        <AppText variant="tiny" tone="muted">
          {legendaPausa}
        </AppText>
      </View>
    </View>
  );
}

export function FocusMethodsScreen({ preview = false }: { preview?: boolean }) {
  const router = useRouter();

  return (
    <Screen gap={0} header={<ScreenHeader title="Métodos de estudo" icon={Clock} />}>
      <AppText tone="muted">
        {preview
          ? `Você respondeu ${usoRecente.questoes} questões usando o ${usoRecente.metodo} nas últimas duas semanas e manteve a sequência em ${usoRecente.diasComSequencia} dos ${usoRecente.diasNaSemana} dias, por isso ele aparece primeiro.`
          : 'Escolha o ritmo de foco e pausa que combina com a sua sessão de estudo.'}
      </AppText>

      <View style={styles.list}>
        <Card padding={16} onPress={() => router.push('/pomodoro')} accessibilityLabel="Pomodoro: 25 minutos de foco e 5 de pausa" style={preview ? styles.current : undefined}>
          <View style={styles.head}>
            <AppText variant="subsection">Pomodoro</AppText>
            {preview ? <Chip label="SEU RITMO ATUAL" tone="primary" /> : null}
          </View>
          <Proporcao foco={25} pausa={5} legendaFoco="25 min de foco" legendaPausa="5 min de pausa" />
        </Card>

        <Card padding={16} onPress={() => router.push('/metodo-5217')} accessibilityLabel="Método 52/17: 52 minutos de foco e 17 de pausa">
          <AppText variant="subsection" style={styles.title}>
            Método 52/17
          </AppText>
          <Proporcao foco={52} pausa={17} legendaFoco="52 min de foco" legendaPausa="17 min de pausa" />
          <AppText variant="caption" tone="muted" style={styles.about}>
            Blocos mais longos. Melhor se você demora para entrar no ritmo, mas rende bem depois de focar.
          </AppText>
        </Card>

        <Card padding={16} onPress={() => router.push('/flowtime')} accessibilityLabel="Flowtime: sem tempo fixo">
          <AppText variant="subsection" style={styles.title}>
            Flowtime
          </AppText>
          <View style={styles.flow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {[10, 18, 8, 16, 6, 14, 9, 17, 7, 13, 10, 16].map((altura, index) => (
              <View key={index} style={[styles.flowBar, { height: altura }]} />
            ))}
          </View>
          <AppText variant="tiny" tone="muted" style={styles.flowCaption}>
            Sem tempo fixo: a pausa é 1/5 do tempo que você focou
          </AppText>
          <AppText variant="caption" tone="muted" style={styles.about}>
            Para quem trava com contagem regressiva e prefere parar quando o foco realmente cair.
          </AppText>
        </Card>
      </View>

      <AppText variant="tiny" tone="muted" align="center" style={styles.footnote}>
        Pode trocar de método a qualquer momento.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 16 },
  current: { borderColor: Colors.primary, borderWidth: 1.5 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  title: { marginBottom: 10 },
  track: { flexDirection: 'row', height: 8, borderRadius: Radius.pill, overflow: 'hidden' },
  legend: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  about: { marginTop: 8 },
  flow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 22 },
  flowBar: { width: 8, borderRadius: 4, backgroundColor: Colors.success },
  flowCaption: { marginTop: 6 },
  footnote: { marginTop: 18 },
});
