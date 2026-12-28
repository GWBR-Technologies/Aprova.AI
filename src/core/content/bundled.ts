// Os dois arquivos são criados na instalação (infra/pacote/preparar.mjs) e ficam fora do repositório:
// sem o acervo, vêm vazios. O grande só é lido quando a revisão dele é mais nova que a local.
import type { ContentPack } from '@contracts/content/content-pack';

import type { BundledContent } from './library';

export const bundledContent: BundledContent = {
  revision: () => (require('../../../assets/content/revision.json') as { revision: number }).revision,
  pack: () => require('../../../assets/content/pack.json') as ContentPack,
};
