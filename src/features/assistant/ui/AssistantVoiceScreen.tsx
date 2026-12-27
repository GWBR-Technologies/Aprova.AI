import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Mic, Square, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { Colors, Elevation, MinTouchTarget, Radius } from '@/constants/theme';
import { transcricaoExemplo } from '@/mocks/assistente';

const alturas = [14, 30, 10, 42, 22, 10, 34, 14, 26, 10, 18];

// Fundo escuro é exceção deliberada ao modo único claro (DESIGN.md §13 e §17). Captura de voz depende de microfone (aprovação).
export function AssistantVoiceScreen() {
  const router = useRouter();
  const [ouvindo, setOuvindo] = useState(true);

  return (
    <Screen
      gap={0}
      scroll={false}
      background={Colors.voiceBackground}
      contentStyle={styles.body}
      header={
        <View style={styles.header}>
          <StatusBar style="light" />
          <IconButton
            icon={X}
            variant="overlay"
            color={Colors.onPrimary}
            accessibilityLabel="Fechar assistente"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          />
          <View style={styles.toggle} accessibilityRole="tablist">
            <View style={[styles.option, styles.optionOn]} accessibilityRole="tab" accessibilityState={{ selected: true }}>
              <AppText variant="label" color={Colors.voiceBackground}>
                Voz
              </AppText>
            </View>
            <Pressable accessibilityRole="tab" accessibilityState={{ selected: false }} onPress={() => router.replace('/assistente-texto')} style={styles.option}>
              <AppText variant="label" color={Colors.voiceTextMuted}>
                Texto
              </AppText>
            </Pressable>
          </View>
          {/* Contrapeso do botão de fechar, sem desenho, para o seletor ficar no centro. */}
          <View style={styles.headerSpacer} />
        </View>
      }>
      <View style={styles.notice}>
        <AppText variant="tiny" color={Colors.voiceNotice} align="center">
          Pode cometer erros. Confira sempre o conteúdo oficial.
        </AppText>
      </View>

      <View style={styles.center}>
        <View style={styles.orbWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.ring, { width: 220, height: 220, borderRadius: 110, opacity: 0.18 }]} />
          <View style={[styles.ring, { width: 172, height: 172, borderRadius: 86, opacity: 0.28 }]} />
          <View style={[styles.glow, { width: 136, height: 136, borderRadius: 68 }]} />
          <View style={[styles.orb, Elevation.floating, { shadowColor: Colors.accent }]}>
            <View style={styles.wave}>
              {alturas.map((altura, index) => (
                <View key={index} style={[styles.bar, { height: ouvindo ? altura : 6 }]} />
              ))}
            </View>
          </View>
        </View>

        <View style={styles.text} accessibilityLiveRegion="polite">
          <AppText variant="subsection" color={Colors.onPrimary} align="center">
            {ouvindo ? 'Ouvindo você...' : 'Conversa pausada'}
          </AppText>
          {ouvindo ? (
            <AppText variant="caption" color={Colors.voiceTextMuted} align="center" style={styles.transcript}>
              “{transcricaoExemplo}”
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ouvindo ? 'Pausar a conversa' : 'Retomar a conversa'}
          onPress={() => setOuvindo((valor) => !valor)}
          style={[styles.stop, Elevation.floating, { shadowColor: Colors.voiceBackground }]}>
          {ouvindo ? <Square size={22} color={Colors.voiceBackground} fill={Colors.voiceBackground} /> : <Mic size={24} color={Colors.voiceBackground} strokeWidth={2} />}
        </Pressable>
        <AppText variant="tiny" color={Colors.voiceTextMuted}>
          {ouvindo ? 'Toque para pausar a conversa' : 'Toque para falar'}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0, maxWidth: undefined },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  headerSpacer: { width: MinTouchTarget },
  toggle: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: Radius.pill, backgroundColor: Colors.voiceControl },
  option: { minHeight: MinTouchTarget, justifyContent: 'center', paddingHorizontal: 16, borderRadius: Radius.pill },
  optionOn: { backgroundColor: Colors.surfaceRaised },
  notice: { backgroundColor: Colors.voiceNoticeSurface, paddingVertical: 8, paddingHorizontal: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28, padding: 20 },
  orbWrap: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 1.2, borderColor: Colors.accent },
  glow: { position: 'absolute', backgroundColor: Colors.accent, opacity: 0.1 },
  orb: { width: 112, height: 112, borderRadius: 56, backgroundColor: Colors.accent, alignItems: 'center', justifyContent: 'center' },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bar: { width: 4, borderRadius: 2, backgroundColor: Colors.onPrimary },
  text: { alignItems: 'center', gap: 6 },
  transcript: { maxWidth: 260 },
  footer: { alignItems: 'center', gap: 12, paddingBottom: 30 },
  stop: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
});
