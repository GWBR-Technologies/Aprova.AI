# src/features

Contextos de negócio do app: `account`, `assistant`, `essay`, `home`, `mock-exams`, `performance`, `questions` e `routine`. Cada um tem só as pastas que usa, entre `commands/`, `queries/`, `events/` e `ui/`.

- Pode importar: `src/core`, `src/components`, `src/hooks`, `src/constants` e `contracts`.
- Não pode importar: outro contexto e `src/app`. Contextos se comunicam por eventos e contratos.

Regras completas em `docs/ARQUITETURA.md` (§10).
