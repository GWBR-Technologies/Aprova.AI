import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { FilterPills } from '@/components/FilterPills';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { RotateCcw, X } from '@/components/icons';
import { Colors, Radius } from '@/constants/theme';
import { filaDeRevisao, filaResumo } from '@/mocks/estudo';

const filtros = [
  { id: 'todas', label: `Todas · ${filaResumo.pendentes}` },
  { id: 'Matemática', label: 'Matemática' },
  { id: 'Português', label: 'Português' },
  { id: 'Química', label: 'Química' },
] as const;

type Filtro = (typeof filtros)[number]['id'];

export function ReviewQueueScreen() {
  const router = useRouter();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const itens = filaDeRevisao.filter((item) => filtro === 'todas' || item.materia === filtro);

  return (
    <Screen gap={0} header={<ScreenHeader title="Questões para revisar" icon={RotateCcw} />}>
      <FilterPills options={filtros} value={filtro} onChange={setFiltro} />

      <View style={styles.list}>
        {itens.length === 0 ? (
          <Card>
            <AppText tone="muted">Nenhuma questão pendente nesta matéria. Bom trabalho.</AppText>
          </Card>
        ) : null}
        {itens.map((item) => (
          <Card key={item.id} padding={13} onPress={() => router.navigate('/estudo')} accessibilityLabel={`${item.titulo}, ${item.materia}, errada em ${item.erradaEm}`}>
            <View style={styles.row}>
              <View style={styles.cross}>
                <X size={15} color={Colors.error} strokeWidth={2.4} />
              </View>
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{item.titulo}</AppText>
                <AppText variant="caption" tone="muted">
                  {item.materia} · errada em {item.erradaEm}
                </AppText>
              </View>
              <Chip label={item.status === 'pendente' ? 'PENDENTE' : 'ERROU DE NOVO'} tone={item.status === 'pendente' ? 'neutral' : 'accent'} />
            </View>
          </Card>
        ))}
      </View>

      <View style={styles.done}>
        <AppText variant="caption" tone="muted" align="center">
          As demais {filaResumo.jaRevisadas} questões já foram revisadas e acertadas. Continue assim.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: 10, marginTop: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cross: { width: 34, height: 34, borderRadius: Radius.md, backgroundColor: Colors.errorTint, alignItems: 'center', justifyContent: 'center' },
  done: { marginTop: 20, padding: 14, borderRadius: Radius.lg - 4, borderWidth: 1, borderStyle: 'dashed', borderColor: Colors.border },
});
