import { type EssayImagePort, EssayImagesUnavailable, type EssayPage, essayPages } from '../../src/application/ports/essay-image.port.ts';

/** Os primeiros bytes de um JPEG, seguidos de um conteúdo que identifica a página. */
export const jpeg = (content = 0) => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, content]);

/** Dublê do armazenamento de fotos: guarda os bytes em memória e pode ser posto fora do ar. */
export function memoryEssayImages() {
  const objects = new Map<string, Uint8Array>();
  const signed: { page: EssayPage; sizeBytes: number; expiresAt: Date }[] = [];
  const removals: EssayPage[][] = [];
  const keyOf = ({ userId, essayId, page }: EssayPage) => `essays/${userId}/${essayId}/${page}`;
  let down = false;
  const reach = () => {
    if (down) throw new EssayImagesUnavailable();
  };

  const images: EssayImagePort = {
    async signUpload(page, opts) {
      reach();
      signed.push({ page, ...opts });
      return { url: 'https://armazenamento.invalid/fotos', fields: { key: keyOf(page) } };
    },
    async sizeOf(page) {
      reach();
      return objects.get(keyOf(page))?.byteLength ?? null;
    },
    async read(page) {
      reach();
      return objects.get(keyOf(page)) ?? null;
    },
    async remove(pages) {
      reach();
      removals.push(pages);
      for (const page of pages) objects.delete(keyOf(page));
    },
    async removeAllOf(userId) {
      reach();
      for (const key of [...objects.keys()]) if (key.startsWith(`essays/${userId}/`)) objects.delete(key);
    },
  };

  return {
    images,
    objects,
    signed,
    removals,
    setDown: (value: boolean) => (down = value),
    put: (page: EssayPage, bytes: Uint8Array) => objects.set(keyOf(page), bytes),
    /** Simula o envio de todas as páginas de uma redação pelo app. */
    upload(userId: string, essayId: string, pageCount = 1) {
      for (const page of essayPages(userId, essayId, pageCount)) objects.set(keyOf(page), jpeg(page.page));
    },
  };
}
