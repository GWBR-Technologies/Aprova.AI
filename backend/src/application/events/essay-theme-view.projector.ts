import { assetIdsOf } from '../../domain/content/image.ts';
import type { Tx } from '../ports/unit-of-work.port.ts';

/** Mesma estratégia do projetor de redações: estado atual do agregado, aplicado por versão. */
export async function projectEssayThemeView(tx: Tx, themeId: string): Promise<boolean> {
  const theme = await tx.essayThemes.find(themeId);
  if (!theme) return false;
  const assetIds = theme.status === 'published' ? assetIdsOf([...theme.instructions, ...theme.supportTexts]) : [];
  return tx.contentReadModels.upsertEssayThemeView(theme, assetIds);
}
