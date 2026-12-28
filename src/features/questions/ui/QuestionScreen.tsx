import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Celebration } from './Celebration';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { ListenButton } from '@/components/ListenButton';
import { ProgressBar } from '@/components/ProgressBar';
import { Screen } from '@/components/Screen';
import { Check, Clock, MessageCircle, X } from '@/components/icons';
import { Colors, MinTouchTarget, Radius, Vestibulares } from '@/constants/theme';
import { formatClock, useCountdown } from '@/hooks/use-countdown';
import { useReadAloud } from '@/hooks/use-read-aloud';
import { questao, type Alternativa } from '@/mocks/questao';

type Estado = 'respondendo' | 'correta' | 'incorreta';

const noop = () => undefined;

function AskAssistant() {
  const router = useRouter();
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push('/assistente-texto')} style={styles.ask}>
      <MessageCircle size={14} color={Colors.primary} strokeWidth={1.8} />
      <AppText variant="label" color={Colors.primary}>
        Ainda com dúvida? Perguntar ao assistente
      </AppText>
    </Pressable>
  );
}

export function QuestionScreen() {
  const router = useRouter();
  const [escolhida, setEscolhida] = useState<Alternativa['id'] | null>(null);
  const [estado, setEstado] = useState<Estado>('respondendo');
  const [numero, setNumero] = useState<number>(questao.numero);

  const { remaining, setRunning } = useCountdown(questao.restanteSimuladoSeg, noop);
  useEffect(() => setRunning(true), [setRunning]);

  const lerEnunciado = useReadAloud(questao.enunciado);
  const lerExplicacao = useReadAloud(questao.explicacao ?? '');
  const respondida = estado !== 'respondendo';
  const enem = Vestibulares[questao.vestibular];

  const confirmar = () => setEstado(escolhida === questao.correta ? 'correta' : 'incorreta');
  const proxima = () => {
    lerEnunciado.stop();
    lerExplicacao.stop();
    setEscolhida(null);
    setEstado('respondendo');
    setNumero((valor) => Math.min(valor + 1, questao.total));
  };

  const footer =
    estado === 'respondendo' ? (
      <Button label="Confirmar resposta" variant="accent" disabled={!escolhida} onPress={confirmar} />
    ) : estado === 'correta' ? (
      <View style={styles.resultFooter}>
        <Celebration titulo="Isso aí! Resposta correta" xp={questao.xpPorAcerto} streak={questao.streakAposAcerto} />
        <Button label="Próxima questão" variant="success" onPress={proxima} />
      </View>
    ) : (
      <View style={styles.resultFooter}>
        <View style={styles.wrong} accessible accessibilityLiveRegion="polite">
          <X size={18} color={Colors.error} strokeWidth={2.5} />
          <AppText variant="bodyStrong" color={Colors.errorText} style={styles.flex}>
            Não foi dessa vez. Essa questão volta na sua fila de revisão.
          </AppText>
        </View>
        <Button label="Próxima questão" variant="primary" onPress={proxima} />
      </View>
    );

  return (
    <Screen
      gap={0}
      footer={footer}
      header={
        <View style={styles.top}>
          <IconButton
            icon={X}
            variant="plain"
            accessibilityLabel="Fechar questão"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
          <View style={styles.flex}>
            <ProgressBar value={numero / questao.total} label="Progresso do simulado" />
          </View>
          <AppText variant="label" tone="muted">
            {numero}/{questao.total}
          </AppText>
        </View>
      }>
      <View style={styles.timer} accessible accessibilityLabel={`${formatClock(remaining)} restantes no simulado`}>
        <Clock size={14} color={Colors.primary} strokeWidth={1.8} />
        <AppText variant="label" color={Colors.primary} style={styles.tabular}>
          {formatClock(remaining)} restantes
        </AppText>
      </View>

      <View style={styles.meta}>
        <View style={styles.chips}>
          <Chip label="ENEM" color={enem.color} background={Colors.primaryTint} />
          {questao.materia ? <Chip label={questao.materia.toUpperCase()} tone="neutral" /> : null}
        </View>
        <ListenButton speaking={lerEnunciado.speaking} onPress={lerEnunciado.toggle} label="a pergunta" />
      </View>

      <AppText variant="reading" style={styles.statement}>
        {questao.enunciado}
      </AppText>

      <View style={styles.options} accessibilityRole="radiogroup">
        {questao.alternativas.map((alternativa) => {
          const selecionada = escolhida === alternativa.id;
          const certa = respondida && alternativa.id === questao.correta;
          const errada = respondida && selecionada && alternativa.id !== questao.correta;
          return (
            <Pressable
              key={alternativa.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selecionada, disabled: respondida }}
              accessibilityLabel={`Alternativa ${alternativa.id}: ${alternativa.texto}${certa ? '. Correta' : ''}${errada ? '. Incorreta' : ''}`}
              disabled={respondida}
              onPress={() => setEscolhida(alternativa.id)}
              style={[styles.option, selecionada && styles.optionSelected, certa && styles.optionCorrect, errada && styles.optionWrong]}>
              <View style={[styles.letter, selecionada && styles.letterSelected, certa && { backgroundColor: Colors.successText }, errada && { backgroundColor: Colors.errorText }]}>
                {certa ? <Check size={14} color={Colors.onPrimary} strokeWidth={3} /> : errada ? <X size={14} color={Colors.onPrimary} strokeWidth={3} /> : (
                  <AppText variant="label" color={selecionada ? Colors.onPrimary : Colors.inkMuted}>
                    {alternativa.id}
                  </AppText>
                )}
              </View>
              <AppText variant="body" style={styles.flex}>
                {alternativa.texto}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {respondida && questao.explicacao ? (
        <Card padding={14} style={styles.explanation}>
          <View style={styles.explainHead}>
            <AppText variant="label" style={styles.flex}>
              Por que a alternativa {questao.correta} está certa
            </AppText>
            <ListenButton speaking={lerExplicacao.speaking} onPress={lerExplicacao.toggle} label={`por que a alternativa ${questao.correta} está certa`} />
          </View>
          <AppText variant="caption" tone="muted" style={styles.explainText}>
            {questao.explicacao}
          </AppText>
          <AskAssistant />
        </Card>
      ) : respondida ? (
        <View style={styles.explanation}>
          <AskAssistant />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', backgroundColor: Colors.primaryTint, borderRadius: Radius.pill, paddingVertical: 6, paddingHorizontal: 14, marginBottom: 14 },
  tabular: { fontVariant: ['tabular-nums'] },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  chips: { flexDirection: 'row', gap: 8 },
  statement: { marginBottom: 20 },
  options: { gap: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, padding: 12, borderRadius: Radius.lg - 4, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.surfaceRaised },
  optionSelected: { borderColor: Colors.primary, backgroundColor: Colors.primaryTint },
  optionCorrect: { borderColor: Colors.success, backgroundColor: Colors.successTint },
  optionWrong: { borderColor: Colors.error, backgroundColor: Colors.errorTint },
  letter: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.neutralTint, alignItems: 'center', justifyContent: 'center' },
  letterSelected: { backgroundColor: Colors.primary },
  explanation: { marginTop: 20 },
  explainHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  explainText: { lineHeight: 20 },
  ask: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, minHeight: MinTouchTarget },
  resultFooter: { gap: 4 },
  wrong: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.errorTint, borderRadius: Radius.md, padding: 12, marginBottom: 10 },
});
