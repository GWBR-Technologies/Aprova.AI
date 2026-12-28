import type { EssayTheme } from '@contracts/queries/get-essay-theme.query';

const EXAM_NAME: Record<EssayTheme['exam'], string> = {
  enem: 'Enem',
  fuvest: 'Fuvest',
  unicamp: 'Unicamp',
  outros: 'Outro vestibular',
};

/** De qual prova o tema saiu, por exemplo "Enem 2022 · regular". */
export const themeOrigin = (theme: Pick<EssayTheme, 'exam' | 'year' | 'application'>) =>
  `${EXAM_NAME[theme.exam]} ${theme.year} · ${theme.application}`;
