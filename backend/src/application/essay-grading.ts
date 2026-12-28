// Ponte para os Workers, que não importam o domínio diretamente (§4.1 do guia).
export { type EssayGrading, gradingResult, isTooShort, tooShortResult } from '../domain/essay/grading.ts';
export { rubricFor } from '../domain/essay/rubric.ts';
