import type { ContentAdminUnitOfWork, StudyTopic } from '../ports/content-admin.port.ts';

/** Acrescenta temas de estudo à lista fechada. Nenhum é apagado; devolve quantos eram novos. */
export function makeRegisterTopicsHandler(deps: { uow: ContentAdminUnitOfWork }) {
  return (topics: StudyTopic[]): Promise<number> => deps.uow.run((tx) => tx.library.addTopics(topics));
}
