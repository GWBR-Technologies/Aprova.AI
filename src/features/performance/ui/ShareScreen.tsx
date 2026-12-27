import { Download, FileText, Flame, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { Monogram } from '@/components/Brand';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { FilterPills } from '@/components/FilterPills';
import { Ring } from '@/components/Ring';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Colors, Radius } from '@/constants/theme';
import { resultadoRedacao } from '@/mocks/redacao';
import { usuario } from '@/mocks/usuario';

const modelos = [
  { id: 'sequencia', label: 'Sequência' },
  { id: 'progresso', label: 'Progresso' },
  { id: 'redacao', label: 'Redação' },
] as const;

type Modelo = (typeof modelos)[number]['id'];

const acertoRecente = 79;

// O card usa cor sólida: o gradiente do protótipo exige uma dependência a aprovar (DESIGN.md §17, item 6).
export function ShareScreen() {
  const [modelo, setModelo] = useState<Modelo>('sequencia');

  const mensagem: Record<Modelo, string> = {
    sequencia: `Estou há ${usuario.streakDias} dias seguidos estudando para o Enem no Aprova.Ai.`,
    progresso: `Estou com ${acertoRecente}% de acerto nas minhas últimas questões no Aprova.Ai.`,
    redacao: `Tirei ${resultadoRedacao.nota} na minha última redação estilo Enem no Aprova.Ai (nota estimada por IA).`,
  };

  const enviar = () => Share.share({ message: mensagem[modelo] });

  return (
    <Screen gap={0} header={<ScreenHeader title="Compartilhar" leading="close" />} contentStyle={styles.content}>
      <FilterPills options={modelos} value={modelo} onChange={setModelo} />

      <View style={styles.card} accessible accessibilityLabel={`Pré-visualização do card. ${mensagem[modelo]}`}>
        <View style={styles.shade} />
        <View style={styles.brand}>
          <Monogram size={26} />
          <AppText variant="label" color={Colors.onPrimary}>
            Aprova.Ai
          </AppText>
        </View>

        {modelo === 'sequencia' ? (
          <View style={styles.center}>
            <View style={styles.badge}>
              <Flame size={40} color={Colors.accent} fill={Colors.accent} strokeWidth={1.6} />
            </View>
            <AppText variant="display" color={Colors.onPrimary} style={styles.big}>
              {usuario.streakDias}
            </AppText>
            <AppText variant="caption" color={Colors.onPrimaryMuted} align="center">
              dias seguidos estudando para o Enem
            </AppText>
            <View style={styles.foot}>
              <View style={styles.footItem}>
                <AppText variant="number" color={Colors.onPrimary}>
                  245
                </AppText>
                <AppText variant="tiny" color={Colors.onPrimaryMuted}>
                  questões
                </AppText>
              </View>
              <View style={styles.footItem}>
                <AppText variant="number" color={Colors.onPrimary}>
                  {usuario.melhorMateria}
                </AppText>
                <AppText variant="tiny" color={Colors.onPrimaryMuted}>
                  matéria forte
                </AppText>
              </View>
            </View>
          </View>
        ) : null}

        {modelo === 'progresso' ? (
          <View style={styles.center}>
            <Ring size={96} stroke={9} progress={acertoRecente / 100} trackColor={Colors.onPrimaryTrack}>
              <AppText variant="number" color={Colors.onPrimary}>
                {acertoRecente}%
              </AppText>
            </Ring>
            <AppText variant="caption" color={Colors.onPrimaryMuted} align="center" style={styles.gap}>
              de acerto nas últimas 245 questões
            </AppText>
            <View style={styles.foot}>
              <View style={styles.footItem}>
                <AppText variant="number" color={Colors.onPrimary}>
                  Nível {usuario.nivel}
                </AppText>
                <AppText variant="tiny" color={Colors.onPrimaryMuted}>
                  progresso
                </AppText>
              </View>
              <View style={styles.footItem}>
                <AppText variant="number" color={Colors.onPrimary}>
                  {usuario.horasEstudadas}h
                </AppText>
                <AppText variant="tiny" color={Colors.onPrimaryMuted}>
                  estudadas
                </AppText>
              </View>
            </View>
          </View>
        ) : null}

        {modelo === 'redacao' ? (
          <View style={styles.center}>
            <View style={styles.badge}>
              <FileText size={34} color={Colors.accent} strokeWidth={1.8} />
            </View>
            <AppText variant="display" color={Colors.onPrimary} style={styles.big}>
              {resultadoRedacao.nota}
            </AppText>
            <AppText variant="caption" color={Colors.onPrimaryMuted} align="center">
              na última redação estilo Enem (nota estimada por IA)
            </AppText>
            <View style={styles.foot}>
              <View style={styles.footItem}>
                <AppText variant="number" color={Colors.onPrimary}>
                  +{resultadoRedacao.deltaAnterior}
                </AppText>
                <AppText variant="tiny" color={Colors.onPrimaryMuted}>
                  vs. anterior
                </AppText>
              </View>
              <View style={styles.footItem}>
                <AppText variant="number" color={Colors.onPrimary}>
                  4
                </AppText>
                <AppText variant="tiny" color={Colors.onPrimaryMuted}>
                  redações feitas
                </AppText>
              </View>
            </View>
          </View>
        ) : null}
      </View>

      <AppText tone="muted" align="center" style={styles.invite}>
        Chame quem também vai fazer a prova para estudar junto.
      </AppText>

      <View style={styles.actions}>
        <Button label="Enviar para amigos" variant="accent" icon={Share2} onPress={enviar} />
        <Button
          label="Salvar imagem"
          variant="tonal"
          icon={Download}
          disabled
          disabledReason="Salvar a imagem ainda não está disponível."
          onPress={() => undefined}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'stretch' },
  card: { marginTop: 18, borderRadius: 22, backgroundColor: Colors.primary, padding: 24, overflow: 'hidden', alignSelf: 'center', width: '100%', maxWidth: 320 },
  shade: { position: 'absolute', right: -70, bottom: -90, width: 260, height: 260, borderRadius: 130, backgroundColor: Colors.brandDeep, opacity: 0.7 },
  brand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 20 },
  center: { alignItems: 'center', gap: 4 },
  badge: { width: 76, height: 76, borderRadius: 38, backgroundColor: Colors.accentOverlay, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  big: { fontSize: 44, lineHeight: 50 },
  gap: { marginTop: 10 },
  foot: { flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: Colors.onPrimaryOverlay, alignSelf: 'stretch' },
  footItem: { alignItems: 'center' },
  invite: { marginTop: 20, marginBottom: 20 },
  actions: { gap: 10, borderRadius: Radius.md },
});
