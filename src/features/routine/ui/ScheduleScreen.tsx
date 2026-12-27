import { useRouter } from 'expo-router';
import { Calendar, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, MinTouchTarget, Radius, Vestibulares } from '@/constants/theme';
import { blocosIniciais, diasIniciais, diasSemana, type Bloco } from '@/mocks/cronograma';

export function ScheduleScreen() {
  const router = useRouter();
  const [dias, setDias] = useState(diasIniciais);
  const [blocos, setBlocos] = useState<readonly Bloco[]>(blocosIniciais);

  const alternar = (index: number) => setDias((atual) => atual.map((on, i) => (i === index ? !on : on)));
  const adicionar = () =>
    setBlocos((atual) => [...atual, { id: `novo-${atual.length + 1}`, titulo: 'Novo bloco de estudo', horario: '18:00 · 30 min', dias: 'Dias selecionados', vestibular: 'enem' }]);

  return (
    <Screen
      gap={0}
      header={<ScreenHeader title="Cronograma de estudo" icon={Calendar} />}
      footer={<Button label="Salvar cronograma" variant="accent" onPress={() => router.back()} />}>
      <AppText tone="muted" style={styles.lead}>
        Escolha os dias da semana em que você costuma estudar. Vamos te lembrar nesses horários.
      </AppText>

      <View style={styles.days}>
        {diasSemana.map((rotulo, index) => (
          <Pressable
            key={`${rotulo}-${index}`}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: dias[index] }}
            accessibilityLabel={['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][index]}
            onPress={() => alternar(index)}
            style={[styles.day, dias[index] ? styles.dayOn : styles.dayOff]}>
            <AppText variant="label" color={dias[index] ? Colors.onPrimary : Colors.inkMuted}>
              {rotulo}
            </AppText>
          </Pressable>
        ))}
      </View>

      <View style={styles.sectionRow}>
        <AppText variant="subsection">Blocos de estudo</AppText>
        <Button size="sm" variant="tonal" icon={Plus} label="Adicionar" onPress={adicionar} />
      </View>

      <View style={styles.list}>
        {blocos.map((bloco) => (
          <Card key={bloco.id} padding={13}>
            <View style={styles.row}>
              <View style={[styles.marker, { backgroundColor: Vestibulares[bloco.vestibular].color }]} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{bloco.titulo}</AppText>
                <AppText variant="caption" tone="muted">
                  {bloco.dias} · {bloco.horario}
                </AppText>
              </View>
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lead: { marginBottom: 18 },
  days: { flexDirection: 'row', gap: 7, marginBottom: 24 },
  day: { flex: 1, minHeight: MinTouchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.md, borderWidth: 1 },
  dayOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dayOff: { backgroundColor: Colors.surfaceRaised, borderColor: Colors.border },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  marker: { width: 10, height: 10, borderRadius: 5 },
});
