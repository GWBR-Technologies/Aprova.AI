export type ContentImageType = 'image/png' | 'image/jpeg';

/** Limite por arquivo: a imagem passa pela API e é baixada antes do simulado. */
export const MAX_CONTENT_IMAGE_BYTES = 1_000_000;

/** Começo do arquivo de cada formato aceito. */
const SIGNATURES: [ContentImageType, number[]][] = [
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ['image/jpeg', [0xff, 0xd8, 0xff]],
];

/** O formato vem dos próprios bytes, e não do nome do arquivo; null para qualquer outro. */
export function contentImageType(bytes: Uint8Array): ContentImageType | null {
  return SIGNATURES.find(([, signature]) => signature.every((byte, i) => bytes[i] === byte))?.[0] ?? null;
}

/** As imagens citadas, sem repetição. */
export function assetIdsOf(blocks: { kind: string; assetId?: string }[]): string[] {
  return [...new Set(blocks.flatMap((b) => (b.kind === 'image' && b.assetId ? [b.assetId] : [])))];
}
