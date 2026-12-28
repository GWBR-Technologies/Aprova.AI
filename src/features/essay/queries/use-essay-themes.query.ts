import { useQuery } from '@tanstack/react-query';

import type { EssayThemeListView } from '@contracts/queries/get-essay-theme-list.query';
import type { EssayThemeView } from '@contracts/queries/get-essay-theme.query';
import type { ExamId } from '@contracts/queries/get-study-profile.query';

import { apiGet } from '@/core/api/http';

import { essayThemeKey, essayThemeListKey } from './query-keys';

// Só o Enem tem rubrica de correção por enquanto; o servidor recusa redações dos demais.
const CORRECTABLE_EXAM: ExamId = 'enem';
// Conteúdo publicado muda pouco.
const STALE_TIME_MS = 5 * 60_000;

/** Temas publicados, do mais recente para o mais antigo. */
export function useEssayThemeList() {
  return useQuery({
    queryKey: essayThemeListKey(CORRECTABLE_EXAM),
    queryFn: () => apiGet<EssayThemeListView>(`/v1/essay-themes?exam=${CORRECTABLE_EXAM}`),
    staleTime: STALE_TIME_MS,
  });
}

/** Proposta completa de um tema, com os textos de apoio. */
export function useEssayTheme(themeId: string | null) {
  return useQuery({
    queryKey: essayThemeKey(themeId ?? ''),
    queryFn: () => apiGet<EssayThemeView>(`/v1/essay-themes/${themeId}`),
    enabled: themeId !== null,
    staleTime: STALE_TIME_MS,
  });
}
