import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { FilterPills } from '@/components/FilterPills';
import { LineChart } from '@/components/LineChart';
import { Colors, Spacing, Vestibulares, type VestibularId } from '@/constants/theme';
import { redacoes } from '@/mocks/redacao';

const provas = [
  { id: 'enem', label: 'Enem' },
  { id: 'fuvest', label: 'Fuvest' },
  { id: 'unicamp', label: 'Unicamp' },
] as const;

/**
 * Evolução das notas, desenhada no design e sem contrato ainda (a rubrica está em aberto):
 * só dados de exemplo, só em desenvolvimento.
 */
export function EssayEvolutionPreview({ onOpenResult }: { onOpenResult: () => void }) {
  const [prova, setProva] = useState<VestibularId>('enem');
  const lista = redacoes.filter((r) => r.vestibular === prova);
  const cronologica = [...lista].reverse();
  const [ultima, anterior] = lista;
  const nome = Vestibulares[prova].label;

  return (
    <View style={styles.section}>
      <Chip label="PRÉVIA COM DADOS DE EXEMPLO" tone="warning" />
      <FilterPills options={provas} value={prova} onChange={setProva} />
      {ultima ? (
        <>
          <Card>
            <View style={styles.head}>
              <View>
                <AppText variant="caption" tone="muted">
                  Última nota ({nome})
                </AppText>
                <AppText variant="display" tone="primary">
                  {ultima.nota}
                  <AppText tone="muted"> / 1000</AppText>
                </AppText>
              </View>
              {anterior ? <Chip label={`+${ultima.nota - anterior.nota} vs. anterior`} tone="success" /> : null}
            </View>
            {cronologica.length >= 2 ? (
              <LineChart
                points={cronologica.map((r) => ({ label: r.data, value: r.nota }))}
                min={600}
                max={900}
                accessibilityLabel={`Evolução das notas: ${cronologica.map((r) => r.nota).join(', ')}`}
              />
            ) : null}
          </Card>
          <AppText variant="tiny" tone="muted">
            Notas estimadas por correção de IA. Não substituem a nota oficial da prova.
          </AppText>
          {lista.map((r) => (
            <Card key={r.id} onPress={onOpenResult} accessibilityLabel={`${r.tema}, nota ${r.nota}, ${r.data}`}>
              <View style={styles.row}>
                <Chip label={String(r.nota)} tone="primary" centered />
                <View style={styles.text}>
                  <AppText variant="bodyStrong">{r.tema}</AppText>
                  <AppText variant="caption" tone="muted">
                    {nome} · {r.data}
                  </AppText>
                </View>
                <ChevronRight size={16} color={Colors.inkMuted} />
              </View>
            </Card>
          ))}
        </>
      ) : (
        <Card>
          <AppText tone="muted">Nenhum exemplo no estilo {nome}.</AppText>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two, marginTop: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1 },
});
