import { useRouter } from 'expo-router';
import { Flame, TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { ProgressBar } from '@/components/ProgressBar';
import { Ring } from '@/components/Ring';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, Radius } from '@/constants/theme';
import { resultadoRedacao as r } from '@/mocks/redacao';

export function EssayResultPreviewScreen() {
  const router = useRouter();

  return (
    <Screen
      gap={0}
      header={<ScreenHeader title="Resultado" leading="close" />}
      footer={
        <View style={styles.footer}>
          <View style={styles.flex}>
            <Button label="Ver evolução" variant="outline" onPress={() => router.navigate('/redacao')} />
          </View>
          <View style={styles.flex}>
            <Button label="Nova redação" variant="accent" onPress={() => router.replace('/redacao/nova')} />
          </View>
        </View>
      }>
      <Card tone="primary" padding={20} style={styles.hero}>
        <AppText variant="caption" color={Colors.onPrimaryMuted} align="center">
          {r.tema}
        </AppText>
        <View style={styles.ring}>
          <Ring size={148} stroke={12} progress={r.nota / 1000} trackColor={Colors.onPrimaryTrack}>
            <AppText variant="display" color={Colors.onPrimary}>
              {r.nota}
            </AppText>
            <AppText variant="tiny" color={Colors.onPrimaryMuted}>
              de 1000
            </AppText>
          </Ring>
        </View>
        <View style={styles.chips}>
          <Chip label={`+${r.deltaAnterior} vs. anterior`} tone="onDark" />
        </View>
      </Card>
      <AppText variant="tiny" tone="muted" align="center" style={styles.note}>
        Nota estimada por IA com base nos critérios do Enem. Não é a nota oficial da prova.
      </AppText>

      <View style={styles.pair}>
        <Card padding={12} style={styles.flex}>
          <Flame size={18} color={Colors.success} strokeWidth={1.8} />
          <AppText variant="label">Ponto forte</AppText>
          <AppText variant="caption" tone="muted">
            {r.pontoForte}
          </AppText>
        </Card>
        <Card padding={12} style={styles.flex}>
          <TriangleAlert size={18} color={Colors.warning} strokeWidth={1.8} />
          <AppText variant="label">A melhorar</AppText>
          <AppText variant="caption" tone="muted">
            {r.aMelhorar}
          </AppText>
        </Card>
      </View>

      <AppText variant="subsection" style={styles.section}>
        Por competência
      </AppText>
      <View style={styles.list}>
        {r.competencias.map((c) => {
          const forte = c.nota >= 180;
          const cor = forte ? Colors.successText : Colors.warningText;
          return (
            <View key={c.id} accessible accessibilityLabel={`${c.id}, ${c.nome}: ${c.nota} de 200`}>
              <View style={styles.compHead}>
                <AppText variant="caption">
                  {c.id} · {c.nome}
                </AppText>
                <AppText variant="label" color={cor}>
                  {c.nota}/200
                </AppText>
              </View>
              <ProgressBar value={c.nota / 200} color={cor} height={7} />
            </View>
          );
        })}
      </View>

      <AppText variant="subsection" style={styles.section}>
        Comentários no texto
      </AppText>
      <View style={styles.list}>
        {r.comentarios.map((c) => (
          <Card key={c.id} padding={14}>
            <View style={styles.commentHead}>
              <View style={styles.badge}>
                <AppText variant="tag" color={Colors.primary}>
                  {c.competencia}
                </AppText>
              </View>
              <AppText variant="label" tone="muted">
                {c.titulo}
              </AppText>
            </View>
            <AppText variant="body" style={styles.quote}>
              {c.antes}
              <AppText variant="bodyStrong" style={styles.mark}>
                {c.trecho}
              </AppText>
              {c.depois}
            </AppText>
            <AppText variant="caption" tone="muted">
              {c.texto}
            </AppText>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footer: { flexDirection: 'row', gap: 10 },
  hero: { gap: 14 },
  ring: { alignItems: 'center' },
  chips: { alignItems: 'center' },
  note: { marginTop: 8, marginBottom: 20 },
  pair: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  section: { marginTop: 24, marginBottom: 10 },
  list: { gap: 10 },
  compHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  badge: { minWidth: 26, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: Colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  quote: { marginBottom: 8 },
  mark: { backgroundColor: Colors.highlight, borderRadius: Radius.sm / 2 },
});
