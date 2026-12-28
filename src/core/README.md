# src/core

Infraestrutura do cliente: cliente HTTP (`api/`), outbox local de comandos (`outbox/`), persistência local (`storage/`), canal de eventos do servidor (`events/`), conteúdo guardado no aparelho (`content/`), lembretes locais (`reminders/`), consentimento (`consent/`), estudo local (`study/`) e conta (`account/`).

- Pode importar: `contracts`.
- Não pode importar: `src/features`, `src/app` e `src/components`.

Regras completas em `docs/ARQUITETURA.md` (§10).
