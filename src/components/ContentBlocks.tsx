import { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';

import { AppText } from './AppText';
import { Colors, Radius, Spacing } from '@/constants/theme';

/** Mesma forma do `ContentBlock` do contrato; aqui só o que a tela precisa. */
export type Block = { kind: 'text'; text: string } | { kind: 'image'; assetId: string; description: string };

/** Endereço local de cada imagem: `undefined` enquanto baixa, `null` quando não há o que mostrar. */
export type BlockImages = Record<string, string | null | undefined>;

/** O que o botão Ouvir lê: o texto e, no lugar de cada imagem, a descrição dela. */
export function blocksText(blocks: Block[]): string {
  return blocks.map((block) => (block.kind === 'text' ? block.text : `Imagem: ${block.description}`)).join('\n');
}

function Picture({ uri, description }: { uri: string; description: string }) {
  // A proporção só é conhecida depois que a imagem carrega.
  const [ratio, setRatio] = useState(4 / 3);
  return (
    <Image
      source={{ uri }}
      accessibilityRole="image"
      accessibilityLabel={description}
      accessible
      resizeMode="contain"
      onLoad={({ nativeEvent: { source } }) => {
        // O evento de algumas plataformas não traz o tamanho; fica a proporção padrão.
        if (source?.width > 0 && source.height > 0) setRatio(source.width / source.height);
      }}
      style={[styles.image, { aspectRatio: ratio }]}
    />
  );
}

export function ContentBlocks({ blocks, images }: { blocks: Block[]; images: BlockImages }) {
  return (
    <View style={styles.blocks}>
      {blocks.map((block, index) => {
        if (block.kind === 'text') {
          return (
            <AppText key={index} variant="reading">
              {block.text}
            </AppText>
          );
        }
        const uri = images[block.assetId];
        if (uri) return <Picture key={index} uri={uri} description={block.description} />;
        return uri === undefined ? (
          <ActivityIndicator key={index} accessibilityLabel={`Carregando imagem: ${block.description}`} />
        ) : (
          <View key={index} style={styles.missing}>
            <AppText tone="muted">Imagem indisponível. Descrição: {block.description}</AppText>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  blocks: { gap: Spacing.two },
  image: { width: '100%', borderRadius: Radius.md, backgroundColor: Colors.surfaceRaised },
  missing: { padding: Spacing.three, borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.border },
});
