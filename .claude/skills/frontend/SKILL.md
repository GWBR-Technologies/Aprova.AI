---
name: frontend
description: Design, implement, review, or fix Expo screens, components, routes, visual states, and responsive web behavior using the local application patterns.
when_to_use: Use for requests involving UI, frontend bugs, screens, components, forms, navigation, responsiveness, accessibility, visual polish, or user flows.
argument-hint: "[feature, screen, component, or UI issue]"
---

# Frontend Implementation Skill

Use this skill for `$ARGUMENTS`.

## Mandatory Context

Before making a frontend decision, read `${CLAUDE_SKILL_DIR}/design.md` and `${CLAUDE_SKILL_DIR}/ai-design-rules.md` completely. Then inspect the affected feature in `src/features/`, shared components, hooks, and the theme in `src/constants/theme.ts`, when they exist.

`design.md` records only decisions supported by this repository. It does not authorize inventing a product domain, pedagogical rule, correction criterion, or visual system.

## Discovery Before Implementation

1. Inspect the affected feature in `src/features/`, composition in `src/app/`, shared components in `src/components/`, supporting hooks, and existing platform-specific files.
2. Reuse the current theme tokens, shared components, and `.web.tsx` overrides when they exist.
3. Identify required user-visible states: default, pressed, focus, disabled, loading, empty, success, error, offline, and pending—only when they apply to the requested behavior.
4. Keep the work scoped to the requested UI behavior. Do not add data services, queues, persistence, authentication, or AI integration without explicit approval.

## Implementation Rules

- Use React Native primitives and `StyleSheet` for shared native UI. Place browser-only behavior in `.web.tsx` files.
- Keep navigation within `src/app/` (Expo Router); route files stay thin and render screens from `src/features/<context>/ui`.
- Reuse the tokens in `src/constants/theme.ts` and existing shared components before creating a new primitive.
- Keep controls understandable without color, pressed state, or icons alone. Provide clear labels, accessible names, visible focus, and generous touch targets.
- Do not create fictional questions, scores, performance data, history, or essay corrections. Request the missing contract first.
- Show asynchronous command states (`received`, `processing`, `completed`, `failed`) and the `asOf` of projected data as defined in `docs/ARQUITETURA.md` (§9).
- Avoid decorative dashboards, metrics, or effects that do not support the user's task.
- Do not introduce libraries, generated UI, or a second styling system without approval.

## Validation and Completion

- Run `npm run lint`, `npm run typecheck`, and `npm test`, and report each result.
- Run a relevant local platform command only when a suitable local target is available.
- Report the local design requirements applied, reused patterns, covered states, validation results, and any product or contract decision still needed.

## Commits, branches, PRs e comunicação

Estas regras valem quando o usuário invocar a skill com `/frontend`. Quando a skill for carregada automaticamente em outra tarefa, valem as regras de `docs/AGENTS.md`, que pedem autorização antes de commit e push.

- Commits seguem sempre o formato `(tipo): Breve descrição do que foi feito.`, com `tipo` sendo `feat`, `imp`, `docs` ou `tests`. Separe os tópicos com ponto final, cada um em uma linha.
- Commits, push da branch e PRs são feitos de forma automatizada, sem pedir confirmação na conversa: use o `git` para commits e o `gh` instalado na máquina para PRs e demais operações no GitHub. Se o `gh` não estiver instalado ou autenticado (`gh auth status`), interrompa e avise o usuário.
- Ao começar cada nova task, troque para a `development` (`git switch development`), rode `git pull origin development` e crie a branch da task a partir dela, para trabalhar sobre o código atualizado e evitar conflitos de merge. Se a `development` não existir no remoto, pare e avise o usuário.
- Nunca commite nem faça push direto na `development`, na `main` ou na `master`. Toda PR tem a `development` como base (`gh pr create --base development`).
- Evite commits em excesso: acumule ao menos 2 alterações e no máximo 4 alterações médias por commit, sempre que possível.
- Toda PR deve ter no mínimo 4 commits médios. Se a branch ainda não tiver isso, não abra a PR: continue acumulando o trabalho ou avise o usuário e proponha juntar o conteúdo com outra branch relacionada. PRs pequenas demais aumentam o custo com GitHub Actions.
- Todo título de PR segue o formato `Feature/Improvements/Documentation/Tests/DevOps - Título breve de 1 linha`, usando apenas a categoria que corresponde à PR.
- Ligue o Auto-Fix em toda PR que abrir: vincule a PR à sessão (`get_status` ou `bind_pr`) e ative o Auto-Fix com `set_monitor`. Se o Auto-Fix não estiver disponível no ambiente, avise o usuário no resumo.
- Comunique-se com os outros devs e engenheiros (agentes e sessões) que trabalham neste mesmo projeto: mandem mensagens uns aos outros (ex.: `ListAgents` e `SendMessage`) para avisar o que cada um está fazendo, alinhar contratos e interfaces e ficar a par do trabalho dos demais. Não envie mensagens a sessões de outros projetos.
- Antes de dar a task como concluída, valide uma a uma todas as regras deste arquivo contra o que você fez: diff, commits, nome da branch, PR e resultados dos testes. Corrija o que estiver violado e inclua no resumo uma checklist curta com o status de cada regra.
- Nunca mencione o Claude em commits, pull requests ou nomes de branch.
- Nunca inclua `Co-Authored-By` ou atribuições semelhantes (ex.: "Generated with Claude Code") em commits, PRs ou branches.
- Nomes de branch seguem o formato `tipo/nomeDescritivo`: `tipo` é `feat`, `imp`, `docs`, `testes`, `ci` ou `devops`, conforme a natureza da alteração, e `nomeDescritivo` fica em camelCase (ex.: `feat/login`, `imp/telaConfiguracoes`, `docs/arquitetura`).
