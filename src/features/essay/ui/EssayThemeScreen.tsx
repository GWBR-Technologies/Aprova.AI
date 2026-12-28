import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';

import type { ContentBlock } from '@contracts/queries/get-exam-paper-questions.query';
import type { EssayThemeView } from '@contracts/queries/get-essay-theme.query';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { ListenButton } from '@/components/ListenButton';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Camera } from '@/components/icons';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useReadAloud } from '@/hooks/use-read-aloud';

import { useEssayTheme } from '../queries/use-essay-themes.query';
import { themeOrigin } from './theme-origin';

const header = <ScreenHeader title="Proposta de redação" />;

const blockText = (block: ContentBlock) => (block.kind === 'text' ? block.text : `Imagem: ${block.description}`);

export type EssayThemeScreenProps = { themeId: string; onPhotograph: () => void };

export function EssayThemeScreen({ themeId, onPhotograph }: EssayThemeScreenProps) {
  const theme = useEssayTheme(themeId);

  if (theme.isPending) {
    return (
      <Screen header={header}>
        <ActivityIndicator accessibilityLabel="Carregando a proposta" />
      </Screen>
    );
  }

  if (theme.isError) {
    return (
      <Screen header={header}>
        <Banner tone="error" announce message="Não foi possível carregar a proposta. Verifique a conexão e tente de novo.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void theme.refetch()} />
        </Banner>
      </Screen>
    );
  }

  return <Proposal theme={theme.data} onPhotograph={onPhotograph} />;
}

function Proposal({ theme, onPhotograph }: { theme: EssayThemeView; onPhotograph: () => void }) {
  const reading = useReadAloud([theme.title, ...theme.instructions.map(blockText), ...theme.supportTexts.map(blockText)].join('. '));
  // O endereço vem do conteúdo publicado: só HTTPS é aberto.
  const canOpenSource = theme.sourceUrl.startsWith('https://');

  return (
    <Screen
      header={header}
      footer={<Button label="Fotografar a redação" variant="accent" icon={Camera} onPress={onPhotograph} />}
    >
      <View style={styles.title}>
        <AppText variant="subsection">{theme.title}</AppText>
        <AppText variant="caption" tone="muted">
          {themeOrigin(theme)} · {theme.genre}
        </AppText>
      </View>
      <View style={styles.listen}>
        <ListenButton speaking={reading.speaking} onPress={reading.toggle} label="a proposta" />
      </View>

      <Blocks title="Instruções" blocks={theme.instructions} />
      <Blocks title="Textos de apoio" blocks={theme.supportTexts} />

      {theme.supportTextsOmitted ? (
        <Banner tone="info" message="Há textos de apoio que não podem ser exibidos aqui. Leia-os na prova oficial." />
      ) : null}
      {canOpenSource ? (
        <Button label="Abrir a prova oficial" variant="outline" onPress={() => void Linking.openURL(theme.sourceUrl)} />
      ) : null}
      <AppText variant="caption" tone="muted">
        {theme.credit}
      </AppText>
      <AppText tone="muted">
        Escreva no papel, sem o seu nome nem outro dado que identifique você, e depois fotografe a folha.
      </AppText>
    </Screen>
  );
}

function Blocks({ title, blocks }: { title: string; blocks: ContentBlock[] }) {
  if (blocks.length === 0) return null;
  return (
    <View style={styles.blocks}>
      <AppText variant="bodyStrong">{title}</AppText>
      {blocks.map((block, index) =>
        block.kind === 'text' ? (
          <AppText key={index}>{block.text}</AppText>
        ) : (
          // Sem rota para baixar o arquivo da imagem, a descrição publicada é o que o aluno vê.
          <View key={index} style={styles.image}>
            <AppText variant="caption" tone="muted">
              {blockText(block)}
            </AppText>
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { gap: Spacing.one },
  listen: { alignItems: 'flex-start' },
  blocks: { gap: Spacing.two },
  image: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
    padding: Spacing.three,
  },
});
