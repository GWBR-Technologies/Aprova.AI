import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, Radius, Vestibulares } from '@/constants/theme';

type Opcao = { id: string; label: string; cor?: string };
type Pergunta = { id: string; titulo: string; ajuda: string; opcoes: readonly Opcao[] };

// As respostas definem o conteúdo da Home. A regra de personalização depende de contrato de produto.
const perguntas: readonly Pergunta[] = [
  {
    id: 'vestibular',
    titulo: 'Qual vestibular você está priorizando agora?',
    ajuda: 'Você pode mudar isso depois nas configurações.',
    opcoes: [
      { id: 'enem', label: 'Enem', cor: Vestibulares.enem.color },
      { id: 'fuvest', label: 'Fuvest', cor: Vestibulares.fuvest.color },
      { id: 'unicamp', label: 'Unicamp', cor: Vestibulares.unicamp.color },
      { id: 'outros', label: 'Outro vestibular' },
    ],
  },
  {
    id: 'prova',
    titulo: 'Quando é a sua prova?',
    ajuda: 'Usamos isso para montar o seu cronograma.',
    opcoes: [
      { id: 'ate-3', label: 'Em até 3 meses' },
      { id: '3-6', label: 'Entre 3 e 6 meses' },
      { id: 'mais-6', label: 'Daqui a mais de 6 meses' },
      { id: 'indefinida', label: 'Ainda não sei' },
    ],
  },
  {
    id: 'tempo',
    titulo: 'Quanto tempo você consegue estudar por dia?',
    ajuda: 'Pode ser pouco. O importante é manter a rotina.',
    opcoes: [
      { id: '30', label: 'Até 30 minutos' },
      { id: '60', label: 'Cerca de 1 hora' },
      { id: '120', label: 'Cerca de 2 horas' },
      { id: '180', label: '3 horas ou mais' },
    ],
  },
  {
    id: 'dificuldade',
    titulo: 'Em qual área você sente mais dificuldade?',
    ajuda: 'Vamos priorizar questões nessa área.',
    opcoes: [
      { id: 'linguagens', label: 'Linguagens' },
      { id: 'matematica', label: 'Matemática' },
      { id: 'natureza', label: 'Ciências da Natureza' },
      { id: 'humanas', label: 'Ciências Humanas' },
    ],
  },
];

export function OnboardingScreen() {
  const router = useRouter();
  const [indice, setIndice] = useState(0);
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const pergunta = perguntas[indice];
  const escolhida = respostas[pergunta.id];
  const ultima = indice === perguntas.length - 1;

  const avancar = () => {
    if (ultima) router.replace('/');
    else setIndice((value) => value + 1);
  };

  return (
    <Screen
      gap={0}
      header={<ScreenHeader title={`Pergunta ${indice + 1} de ${perguntas.length}`} leading={indice === 0 ? 'none' : 'back'} />}
      footer={<Button variant="accent" label={ultima ? 'Montar minha Home' : 'Continuar'} disabled={!escolhida} onPress={avancar} />}>
      <ProgressBar value={(indice + (escolhida ? 1 : 0)) / perguntas.length} label="Progresso do questionário" />
      <AppText variant="screenTitle" style={styles.title}>
        {pergunta.titulo}
      </AppText>
      <AppText tone="muted" style={styles.help}>
        {pergunta.ajuda}
      </AppText>
      <View style={styles.options}>
        {pergunta.opcoes.map((opcao) => {
          const selecionada = escolhida === opcao.id;
          return (
            <Pressable
              key={opcao.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selecionada }}
              accessibilityLabel={opcao.label}
              onPress={() => setRespostas((current) => ({ ...current, [pergunta.id]: opcao.id }))}>
              <Card padding={14} style={selecionada ? styles.selected : undefined}>
                <View style={styles.optionRow}>
                  <View style={[styles.radio, selecionada && styles.radioOn]}>{selecionada ? <View style={styles.dot} /> : null}</View>
                  <AppText variant="bodyStrong" style={styles.flex}>
                    {opcao.label}
                  </AppText>
                  {opcao.cor ? <View style={[styles.swatch, { backgroundColor: opcao.cor }]} /> : null}
                </View>
              </Card>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, lineHeight: 28, marginTop: 24, marginBottom: 6 },
  help: { marginBottom: 20 },
  options: { gap: 10 },
  selected: { borderColor: Colors.primary, borderWidth: 2 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: Colors.primary },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  swatch: { width: 14, height: 14, borderRadius: Radius.sm },
});
