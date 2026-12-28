import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { FilterPills } from '@/components/FilterPills';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Clock } from '@/components/icons';
import { Colors } from '@/constants/theme';
import { simulados } from '@/mocks/simulados';

const filtros = [
  { id: 'todos', label: 'Todos' },
  { id: 'Enem', label: 'Enem' },
  { id: 'Fuvest', label: 'Fuvest' },
  { id: 'Unicamp', label: 'Unicamp' },
] as const;

type Filtro = (typeof filtros)[number]['id'];

function horas(segundos: number) {
  const h = Math.floor(segundos / 3600);
  const m = Math.round((segundos % 3600) / 60);
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

export function MockExamsScreen({ preview = false }: { preview?: boolean }) {
  return preview ? (
    <MockExamsPreview />
  ) : (
    <Screen header={<ScreenHeader title="Simulados" icon={Clock} leading="none" />}>
      <EmptyState icon={Clock} title="Simulados indisponíveis" message="Os simulados ainda não estão disponíveis nesta versão do app." />
    </Screen>
  );
}

function MockExamsPreview() {
  const router = useRouter();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [escolhendoLingua, setEscolhendoLingua] = useState<string | null>(null);
  const visiveis = simulados.filter((s) => filtro === 'todos' || s.titulo.startsWith(filtro));

  return (
    <Screen gap={0} header={<ScreenHeader title="Simulados" icon={Clock} leading="none" />}>
      <FilterPills options={filtros} value={filtro} onChange={setFiltro} />
      <AppText variant="caption" tone="muted" style={styles.lead}>
        Provas anteriores no formato oficial, com cronômetro e correção automática.
      </AppText>

      <View style={styles.list}>
        {visiveis.length === 0 ? (
          <Card>
            <AppText tone="muted">Nenhum simulado de {filtro} disponível ainda.</AppText>
          </Card>
        ) : null}
        {visiveis.map((simulado) => (
          <Card key={simulado.id} padding={16}>
            <View style={styles.head}>
              <AppText variant="subsection" style={styles.flex}>
                {simulado.titulo}
              </AppText>
              {simulado.status === 'andamento' ? <Chip label="EM ANDAMENTO" tone="accent" /> : null}
              {simulado.status === 'concluido' ? <Chip label="CONCLUÍDO" tone="success" /> : null}
            </View>

            {simulado.status === 'andamento' ? (
              <>
                <View style={styles.bar}>
                  <ProgressBar value={simulado.questaoAtual / simulado.total} color={Colors.accent} height={6} label="Progresso do simulado" />
                </View>
                <View style={styles.timeRow}>
                  <Clock size={13} color={Colors.inkMuted} strokeWidth={1.8} />
                  <AppText variant="caption" tone="muted" style={styles.tabular}>
                    {horas(simulado.restanteSeg)} restantes de {horas(simulado.duracaoSeg)}
                  </AppText>
                </View>
                <Button label={`Continuar · questão ${simulado.questaoAtual}/${simulado.total}`} variant="accent" onPress={() => router.push('/questao')} />
              </>
            ) : null}

            {simulado.status === 'concluido' ? (
              <>
                <AppText variant="caption" tone="muted" style={styles.meta}>
                  {simulado.acertos} de {simulado.total} questões corretas
                </AppText>
                <Button label="Ver resultado" variant="outline" onPress={() => router.push('/resultado-simulado')} />
              </>
            ) : null}

            {simulado.status === 'disponivel' ? (
              <>
                <AppText variant="caption" tone="muted" style={styles.meta}>
                  {simulado.total} questões · {horas(simulado.duracaoSeg)} · correção automática
                </AppText>
                {escolhendoLingua === simulado.id ? (
                  <View style={styles.language}>
                    <AppText variant="bodyStrong">Qual língua estrangeira você vai fazer?</AppText>
                    <View style={styles.languages}>
                      {['Inglês', 'Espanhol'].map((lingua) => (
                        <View key={lingua} style={styles.flex}>
                          <Button label={lingua} variant="outline" onPress={() => router.push('/questao')} />
                        </View>
                      ))}
                    </View>
                  </View>
                ) : (
                  <Button
                    label="Iniciar simulado"
                    variant="primary"
                    onPress={() => (simulado.perguntaLingua ? setEscolhendoLingua(simulado.id) : router.push('/questao'))}
                  />
                )}
              </>
            ) : null}
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lead: { marginTop: 14, marginBottom: 16 },
  list: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { marginTop: 12, marginBottom: 8 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 12 },
  tabular: { fontVariant: ['tabular-nums'] },
  meta: { marginTop: 6, marginBottom: 12 },
  language: { gap: 8 },
  languages: { flexDirection: 'row', gap: 10 },
});
