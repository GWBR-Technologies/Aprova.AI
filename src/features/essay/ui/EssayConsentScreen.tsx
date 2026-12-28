import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Spacing } from '@/constants/theme';

/**
 * Versão do texto abaixo. O aceite é gravado com ela; se o servidor exigir outra, o app não aceita em
 * nome do aluno um texto que não mostrou.
 */
export const CONSENT_TEXT_VERSION = 'provisorio-1';

// Texto provisório: o definitivo é do produto e do jurídico.
const TOPICS = [
  { title: 'O que é enviado', text: 'As fotos da folha da sua redação.' },
  { title: 'Para quem', text: 'Um provedor de inteligência artificial, fora do Brasil.' },
  { title: 'Para quê', text: 'Transcrever o texto e fazer a correção.' },
  {
    title: 'Por quanto tempo',
    text: 'As fotos são apagadas do servidor depois da correção. A transcrição e a nota ficam no seu histórico.',
  },
];

export type EssayConsentScreenProps = {
  accepting: boolean;
  failed: boolean;
  onAccept: () => void;
  onDecline: () => void;
};

export function EssayConsentScreen({ accepting, failed, onAccept, onDecline }: EssayConsentScreenProps) {
  return (
    <Screen
      header={<ScreenHeader title="Antes de enviar" leading="close" onBack={onDecline} />}
      footer={
        <View style={styles.actions}>
          <Button label="Autorizar e continuar" variant="accent" loading={accepting} onPress={onAccept} />
          <Button label="Agora não" variant="outline" disabled={accepting} onPress={onDecline} />
        </View>
      }
    >
      <AppText variant="subsection">Correção com inteligência artificial</AppText>
      <Banner tone="warning" message="Texto provisório: a versão final ainda será definida." />
      {failed ? <Banner tone="error" announce message="Não foi possível registrar sua autorização. Tente de novo." /> : null}
      {TOPICS.map((topic) => (
        <Card key={topic.title} style={styles.topic}>
          <AppText variant="bodyStrong">{topic.title}</AppText>
          <AppText>{topic.text}</AppText>
        </Card>
      ))}
      <AppText tone="muted">Não escreva na folha o seu nome nem outro dado que identifique você.</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: Spacing.two },
  topic: { gap: Spacing.one },
});
