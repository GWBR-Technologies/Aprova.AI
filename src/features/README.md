# src/features

Contextos de negócio do app. Hoje existem `account` (somente `ui/`) e `essay` (`commands/`, `queries/`, `events/` e `ui/`). Os contextos `questions`, `routine`, `mock-exams` e `performance` ainda não têm pasta: cada um nasce com `commands/`, `queries/`, `events/` e `ui/` no primeiro uso.

- Pode importar: `src/core`, `src/components`, `src/hooks`, `src/constants` e `contracts`.
- Não pode importar: outro contexto e `src/app`. Contextos se comunicam por eventos e contratos.

Regras completas em `docs/ARQUITETURA.md` (§10).
