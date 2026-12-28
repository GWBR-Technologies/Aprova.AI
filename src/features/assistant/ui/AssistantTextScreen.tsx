import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Monogram } from '@/components/Brand';
import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/IconButton';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Mic, Send, X } from '@/components/icons';
import { Colors, Fonts, MinTouchTarget, Radius } from '@/constants/theme';
import { conversaExemplo, sugestoes, type Mensagem } from '@/mocks/assistente';

type Modo = 'voz' | 'texto';

// Sem serviço de IA conectado: a mensagem do aluno entra na conversa e a tela informa que a resposta não está disponível.
export function AssistantTextScreen() {
  const router = useRouter();
  const [mensagens, setMensagens] = useState<readonly Mensagem[]>(conversaExemplo);
  const [texto, setTexto] = useState('');

  const enviar = (conteudo: string) => {
    const limpo = conteudo.trim();
    if (!limpo) return;
    setMensagens((atual) => [
      ...atual,
      { id: `aluno-${atual.length}`, autor: 'aluno', texto: limpo },
      { id: `sistema-${atual.length}`, autor: 'assistente', texto: 'O assistente ainda não está conectado a um serviço de IA nesta versão, então não consigo responder agora.' },
    ]);
    setTexto('');
  };

  return (
    <Screen
      gap={0}
      scroll={false}
      contentStyle={styles.noPad}
      header={
        <View style={styles.header}>
          <IconButton
            icon={X}
            variant="plain"
            accessibilityLabel="Fechar assistente"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
          <Monogram size={34} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong" accessibilityRole="header">
              Assistente Aprova.Ai
            </AppText>
            <AppText variant="tiny" tone="muted">
              Sobre: Funções do 1º grau
            </AppText>
          </View>
        </View>
      }>
      <View style={styles.toggle}>
        <View style={styles.toggleBox}>
          <Segmented<Modo>
            options={[
              { id: 'voz', label: 'Voz' },
              { id: 'texto', label: 'Texto' },
            ]}
            value="texto"
            onChange={(modo) => modo === 'voz' && router.replace('/assistente-voz')}
          />
        </View>
      </View>
      <Notice text="Pode cometer erros. Confira sempre o conteúdo oficial da matéria." />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.flex} contentContainerStyle={styles.list}>
          {mensagens.map((m) => (
            <View key={m.id} style={[styles.bubble, m.autor === 'aluno' ? styles.mine : styles.theirs]} accessible accessibilityLabel={`${m.autor === 'aluno' ? 'Você' : 'Assistente'}: ${m.texto}`}>
              <AppText color={m.autor === 'aluno' ? Colors.onPrimary : Colors.ink}>{m.texto}</AppText>
            </View>
          ))}
          <View style={styles.suggestions}>
            {sugestoes.map((s) => (
              <Pressable key={s} accessibilityRole="button" onPress={() => enviar(s)} style={styles.suggestion}>
                <AppText variant="label" color={Colors.primary}>
                  {s}
                </AppText>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        <View style={styles.inputRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Falar por voz" onPress={() => router.replace('/assistente-voz')} style={styles.mic}>
            <Mic size={17} color={Colors.primary} strokeWidth={1.8} />
          </Pressable>
          <TextInput
            accessibilityLabel="Mensagem para o assistente"
            value={texto}
            onChangeText={setTexto}
            placeholder="Pergunte alguma coisa..."
            placeholderTextColor={Colors.inkMuted}
            onSubmitEditing={() => enviar(texto)}
            returnKeyType="send"
            style={styles.input}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Enviar" disabled={!texto.trim()} onPress={() => enviar(texto)} style={[styles.send, !texto.trim() && styles.sendOff]}>
            <Send size={17} color={Colors.onAccent} strokeWidth={2} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  noPad: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0, maxWidth: undefined },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, backgroundColor: Colors.surfaceRaised, borderBottomWidth: 1, borderBottomColor: Colors.border },
  toggle: { alignItems: 'center', paddingTop: 10, paddingBottom: 10 },
  toggleBox: { width: 200 },
  list: { padding: 20, gap: 14 },
  bubble: { maxWidth: '86%', paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14 },
  mine: { alignSelf: 'flex-end', backgroundColor: Colors.primary, borderBottomRightRadius: 2 },
  theirs: { alignSelf: 'flex-start', backgroundColor: Colors.surfaceRaised, borderWidth: 1, borderColor: Colors.border, borderBottomLeftRadius: 2 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suggestion: { minHeight: MinTouchTarget, justifyContent: 'center', paddingHorizontal: 12, borderRadius: Radius.pill, backgroundColor: Colors.primaryTint },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 22, backgroundColor: Colors.surfaceRaised, borderTopWidth: 1, borderTopColor: Colors.border },
  mic: { width: MinTouchTarget, height: MinTouchTarget, borderRadius: Radius.pill, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: MinTouchTarget, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.pill, paddingHorizontal: 16, fontFamily: Fonts.regular, fontSize: 14.5, backgroundColor: Colors.surface, color: Colors.ink },
  send: { width: MinTouchTarget, height: MinTouchTarget, borderRadius: Radius.pill, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.5 },
});
