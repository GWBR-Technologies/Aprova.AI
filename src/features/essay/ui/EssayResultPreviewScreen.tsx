import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { resultadoRedacao as r } from '@/mocks/redacao';

import { EssayResultView } from './EssayResultView';

/** O resultado com dados de exemplo, só em desenvolvimento. */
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
      <EssayResultView
        result={r.resultado}
        transcript={r.transcricao}
        themeTitle={r.tema}
        chip={<Chip label={`+${r.deltaAnterior} vs. anterior`} tone="onDark" centered />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footer: { flexDirection: 'row', gap: 10 },
});
