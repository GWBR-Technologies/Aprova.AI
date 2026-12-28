// Toda rota de `src/app/` é registrada no layout raiz a partir destas listas; o que ficasse de
// fora entraria no app sem proteção de sessão (conferido em routes.test.ts).

/** Exigem sessão. */
export const SIGNED_IN_ROUTES = [
  '(tabs)',
  'redacao/nova',
  'redacao/tema/[themeId]',
  'redacao/foto',
  'redacao/[essayId]',
  'treino',
  'simulado/[paperId]',
  'simulado/andamento',
  'simulado/resultado/[mockExamId]',
  '(foco)/metodos-estudo',
  '(foco)/pomodoro',
  '(foco)/pomodoro-config',
  '(foco)/metodo-5217',
  '(foco)/flowtime',
  '(entrada)/onboarding',
  '(conta)/excluir-conta',
  '(conta)/uso-de-ia',
  '(conta)/avisos',
  '(planejamento)/cronograma',
  '(planejamento)/objetivo-nota',
  '(planejamento)/desempenho',
  '(questoes)/fila-revisao',
  'relatar',
] as const;

/**
 * Telas sem backend, com dados de exemplo de `src/mocks/`: exigem sessão e só existem em
 * desenvolvimento, para que nenhum número fictício chegue a um aluno.
 */
export const DEV_ONLY_ROUTES = [
  '(questoes)/revisao-conteudo',
  '(redacoes)/redacao-resultado',
  '(gamificacao)/conquistas',
  '(gamificacao)/compartilhar',
  '(gamificacao)/paywall',
  '(assistente)/assistente-texto',
  '(assistente)/assistente-voz',
] as const;

/** Só sem sessão. */
export const SIGNED_OUT_ROUTES = ['login'] as const;
