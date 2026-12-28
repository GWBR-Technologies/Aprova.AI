import type { ContentChangesStore } from '../ports/content-changes.port.ts';
import { CONTENT_SCHEMA_VERSION, makeGetContentChangesHandler } from '../queries/get-content-changes.handler.ts';

import type { ContentPack } from '@contracts/content/content-pack.ts';

const PAGE = 500;

/** O acervo publicado inteiro, no mesmo formato das diferenças. Quem chama garante leituras do mesmo instante. */
export function makeBuildContentPackHandler(deps: { reads: ContentChangesStore; now: () => Date }) {
  const getChanges = makeGetContentChangesHandler(deps);

  return async (): Promise<ContentPack> => {
    const { revision } = await deps.reads.current();
    const pack: ContentPack = { schemaVersion: CONTENT_SCHEMA_VERSION, revision, generatedAt: deps.now().toISOString(), papers: [], questions: [], topics: [] };
    const topics = new Map<string, ContentPack['topics'][number]>();
    let after: string | undefined;
    do {
      const page = await getChanges({ since: 0, after, limit: PAGE });
      pack.papers.push(...page.papers);
      pack.questions.push(...page.questions);
      for (const topic of page.topics) topics.set(topic.topicId, topic);
      after = page.nextAfter ?? undefined;
    } while (after);
    pack.topics.push(...topics.values());
    return pack;
  };
}
