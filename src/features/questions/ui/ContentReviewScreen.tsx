import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Toggle } from '@/components/Toggle';
import { BookOpen, MessageCircle, Play, Square } from '@/components/icons';
import { Colors, Fonts, MinTouchTarget, Radius } from '@/constants/theme';
import { useReadAloud } from '@/hooks/use-read-aloud';
import { revisaoConteudo as c } from '@/mocks/estudo';

export function ContentReviewScreen() {
  const router = useRouter();
  const [autoplay, setAutoplay] = useState(true);
  const [lido, setLido] = useState(false);
  const leitura = useReadAloud([...c.paragrafos, c.exemplo].join(' '));
  const Icone = leitura.speaking ? Square : Play;

  return (
    <Screen
      gap={0}
      header={<ScreenHeader title={c.tema} subtitle={c.materia} icon={BookOpen} />}
      footer={<Button label="Praticar questões deste tema" variant="accent" onPress={() => router.navigate('/estudo')} />}>
      <Card tone="primary" padding={12}>
        <View style={styles.audio}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={leitura.speaking ? 'Parar leitura' : 'Ouvir conteúdo em voz alta'}
            onPress={leitura.toggle}
            style={styles.play}>
            <Icone size={16} color={Colors.primary} fill={Colors.primary} />
          </Pressable>
          <View style={styles.flex}>
            <AppText variant="label" color={Colors.onPrimary} style={styles.audioTitle}>
              Ouvir este conteúdo
            </AppText>
            <ProgressBar value={0} color={Colors.onPrimary} height={4} label="Progresso da leitura em voz alta" />
          </View>
          <AppText variant="tiny" color={Colors.onPrimaryMuted}>
            1x
          </AppText>
        </View>
      </Card>

      <View style={styles.autoplay}>
        <AppText variant="caption" tone="muted" style={styles.flex}>
          Reproduzir automaticamente ao abrir
        </AppText>
        <Toggle label="Reproduzir automaticamente ao abrir o conteúdo" value={autoplay} onValueChange={setAutoplay} />
      </View>

      <ProgressBar value={lido ? 1 : 0} color={Colors.success} height={5} label="Leitura do tema" />
      <View style={styles.readRow}>
        <AppText variant="tiny" tone="muted">
          {lido ? 'Lido' : 'Ainda não lido'}
        </AppText>
        <Pressable accessibilityRole="button" onPress={() => setLido((valor) => !valor)} style={styles.mark}>
          <AppText variant="tiny" color={Colors.primary} style={styles.link}>
            {lido ? 'Desmarcar como lido' : 'Marcar como lido'}
          </AppText>
        </Pressable>
      </View>

      {c.paragrafos.map((texto) => (
        <AppText key={texto.slice(0, 24)} variant="reading" style={styles.paragraph}>
          {texto}
        </AppText>
      ))}

      <Card padding={14}>
        <AppText variant="label" style={styles.exampleTitle}>
          Exemplo resolvido
        </AppText>
        <AppText variant="caption" tone="muted">
          {c.exemplo}
        </AppText>
      </Card>

      <Pressable accessibilityRole="link" onPress={() => router.push('/assistente-texto')} style={styles.ask}>
        <MessageCircle size={16} color={Colors.primary} strokeWidth={1.8} />
        <AppText variant="label" color={Colors.primary}>
          Tirar dúvida com o assistente
        </AppText>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  audio: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  play: { width: MinTouchTarget, height: MinTouchTarget, borderRadius: Radius.pill, backgroundColor: Colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  audioTitle: { marginBottom: 8 },
  autoplay: { flexDirection: 'row', alignItems: 'center', marginVertical: 12, paddingHorizontal: 2 },
  readRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, marginBottom: 20 },
  link: { fontFamily: Fonts.semiBold },
  paragraph: { marginBottom: 16 },
  exampleTitle: { marginBottom: 6 },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, minHeight: MinTouchTarget },
  mark: { minHeight: MinTouchTarget, justifyContent: 'center' },
});
