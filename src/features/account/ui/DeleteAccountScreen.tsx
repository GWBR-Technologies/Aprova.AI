import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Toggle } from '@/components/Toggle';
import { MinTouchTarget, Spacing } from '@/constants/theme';

const UNAVAILABLE = 'A exclusão ainda não está disponível nesta versão do app.';
const UNDERSTOOD = 'Entendi que não é possível desfazer';

// O que a exclusão apaga e o que ainda fica por um tempo, como aprovado em 27/12/2026.
const LOST = [
  'Suas redações, com as transcrições e as notas',
  'Seu perfil de estudo, suas metas e seu cronograma',
  'Seu histórico de foco, questões e simulados',
  'Tudo o que ainda está só neste aparelho, esperando envio',
  'O acesso a esta conta: entrar de novo cria uma conta nova, sem histórico',
];

export type DeleteAccountScreenProps = {
  onClose: () => void;
  /** Ausente enquanto o servidor não tem a exclusão: a tela explica e não apaga nada. */
  onConfirm?: () => void;
};

export function DeleteAccountScreen({ onClose, onConfirm }: DeleteAccountScreenProps) {
  const [understood, setUnderstood] = useState(false);

  return (
    <Screen
      header={<ScreenHeader title="Excluir conta" onBack={onClose} />}
      footer={
        <View style={styles.actions}>
          <Button label="Manter minha conta" onPress={onClose} />
          <Button
            label="Excluir minha conta"
            variant="outline"
            disabled={!onConfirm || !understood}
            disabledReason={onConfirm ? 'Confirme que entendeu para continuar.' : UNAVAILABLE}
            onPress={() => onConfirm?.()}
          />
        </View>
      }
    >
      <Banner tone="warning" message="A exclusão não pode ser desfeita." />

      <AppText variant="subsection">O que você perde</AppText>
      <Card style={styles.list}>
        {LOST.map((item) => (
          <AppText key={item}>• {item}</AppText>
        ))}
      </Card>

      <AppText variant="subsection">Assinatura</AppText>
      <AppText>Se você tiver uma assinatura, a cobrança continua até você cancelá-la na loja de aplicativos.</AppText>

      <AppText variant="subsection">O que fica por um tempo</AppText>
      <AppText>
        Cópias de segurança cifradas ainda guardam os dados até expirarem, em cerca de 3 meses. Um registro mínimo, com um
        código derivado do seu login e a data, é mantido para a exclusão continuar valendo se uma cópia for restaurada.
      </AppText>

      {/* A linha inteira alterna, para o toque não depender do tamanho da chave; o leitor de tela foca a chave. */}
      <Pressable accessible={false} style={styles.confirm} onPress={() => setUnderstood((value) => !value)}>
        <AppText style={styles.confirmText}>{UNDERSTOOD}</AppText>
        <Toggle value={understood} onValueChange={setUnderstood} label={UNDERSTOOD} />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { gap: Spacing.two },
  list: { gap: Spacing.two },
  confirm: { minHeight: MinTouchTarget, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  confirmText: { flex: 1 },
});
