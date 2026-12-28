# backend/src/workers

Um processador BullMQ por fila. Hoje há consumidor para `projections`, `mock-exam-processing`, `account-deletion` e `notifications`, e para `essay-correction`, que só é consumida quando `AI_PROMPT_VERSION` está definida e registrada. Cada handler é idempotente por `eventId`.

- Pode importar: `application` e `contracts`.
- Não pode importar: `infrastructure` (a ligação é feita em `bootstrap/`) e `api`.

Hoje há pastas para `account-deletion/`, `essay-correction/`, `mock-exam-processing/`, `notifications/`, `projections/` e `relay/` (relay do outbox, reconciliador e limpeza).

Regras completas em `docs/ARQUITETURA.md` (§10).
