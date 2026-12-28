<h1 align="center">Aprova.AI</h1>

<p align="center">
  Aplicativo multiplataforma da GWBR Technologies, desenvolvido com Expo, React Native e TypeScript.
  <br />
  Em desenvolvimento e ainda sem versão publicada. O código já tem as telas de entrada, estudo, simulados, redação, foco, desempenho e conta; o que ainda não está ligado ao servidor está em [Estado atual e limites conhecidos](#estado-atual-e-limites-conhecidos).
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-Em%20Desenvolvimento-blue" alt="Status do Projeto" />
  <img src="https://img.shields.io/badge/License-MIT-yellow" alt="Licença MIT" />
  <img src="https://img.shields.io/badge/Platform-Mobile%20%26%20Web-green" alt="Plataformas: Mobile e Web" />
</p>

---

## Tecnologias / Tech Stack

<p align="center">
  <img src="https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&amp;logo=react&amp;logoColor=61DAFB" alt="React Native" />
  <img src="https://img.shields.io/badge/Expo-000020?style=for-the-badge&amp;logo=expo&amp;logoColor=white" alt="Expo" />
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&amp;logo=react&amp;logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" />
</p>

| Tecnologia | Versão declarada | Uso |
| --- | --- | --- |
| Expo | `~57.0.24` | Ambiente de desenvolvimento e integração com as plataformas |
| React Native | `0.86.3` | Componentes e interface do aplicativo |
| React | `19.2.3` | Composição de componentes |
| TypeScript | `~6.0.3` | Tipagem estática, com modo estrito habilitado |

---

## Sumário

- [Arquitetura](#arquitetura)
- [Pré-requisitos](#pré-requisitos)
- [Obter o projeto](#obter-o-projeto)
- [Configuração de ambiente](#configuração-de-ambiente)
- [Instalação e primeira execução](#instalação-e-primeira-execução)
- [Backend local](#backend-local)
- [Comandos de desenvolvimento](#comandos-de-desenvolvimento)
- [Estrutura de arquivos](#estrutura-de-arquivos)
- [Boas práticas para colaboração](#boas-práticas-para-colaboração)
- [Estado atual e limites conhecidos](#estado-atual-e-limites-conhecidos)
- [Documentação complementar](#documentação-complementar)
- [Licença](#licença)

## Arquitetura

O Aprova.AI adota **Event-Driven Architecture + CQRS**. O que o aluno faz na
tela (comandos) é separado do que o sistema processa em segundo plano
(consultas e IA): o app responde de imediato (`202 Accepted`, por exemplo
“Redação recebida com sucesso!”) e Workers consomem filas **BullMQ + Redis**
para chamar a IA (GPT 6.1 - Terra) sem risco de timeout na API. A arquitetura
completa, as decisões, os fluxos e as regras de organização de diretórios estão
em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md), também disponível em PDF
([`docs/ARQUITETURA.pdf`](docs/ARQUITETURA.pdf)). Cada equipe tem um guia de
implementação (Front-End, Back-End e DevOps) em `docs/`, com o PDF correspondente.

O aplicativo Expo (Expo Router, outbox local, cliente HTTP, sessão, estudo, simulados, foco,
desempenho, redação, conta, lembretes e aviso por push) está em `src/`. O backend (API de comandos e
consultas, relay do outbox e Workers) está em `backend/`, com dependências e
scripts próprios, e os contratos entre os dois estão em `contracts/`. O estado
de cada marco e o que continua bloqueado estão no §21 de
[`docs/IMPLEMENTACAO-BACKEND.md`](docs/IMPLEMENTACAO-BACKEND.md) e no §18 de
[`docs/IMPLEMENTACAO-FRONTEND.md`](docs/IMPLEMENTACAO-FRONTEND.md).
A camada de DevOps (`infra/`, `.github/`, `backend/Dockerfile` e `eas.json`) está descrita em
[`docs/IMPLEMENTACAO-DEVOPS.md`](docs/IMPLEMENTACAO-DEVOPS.md) e em [`infra/README.md`](infra/README.md).

| Arquivo ou diretório | Responsabilidade |
| --- | --- |
| `src/app/` | Somente rotas do Expo Router (`main` do `package.json` é `expo-router/entry`) e providers do layout raiz |
| `src/components/` | UI compartilhada: `AppText`, `Button`, `Banner`, `Screen`, `OfflineBanner` |
| `src/constants/theme.ts` | Tokens visuais do Design System (cores, espaçamento, raios, tipografia) |
| `src/features/` | Contextos de negócio do app, cada um com comandos, consultas, eventos e UI |
| `src/core/` | Infraestrutura do cliente: HTTP, outbox local, persistência e eventos |
| `contracts/` | Contrato entre app e backend: comandos, consultas e eventos |
| `backend/src/` | API de comandos e consultas e Workers (domínio, aplicação, infraestrutura) |
| `infra/` | Implantação: Docker Compose, Caddyfile, scripts, temporizadores e observabilidade |
| `.github/` | Integração e entrega contínuas (fluxos do GitHub Actions) e Dependabot |
| `eas.json` | Perfis do EAS Build |
| `assets/` | Ícones e imagens do aplicativo |
| `app.json` | Nome, orientação e configuração das plataformas |
| `tsconfig.json` | Configuração do TypeScript, estendendo a base do Expo |
| `docs/` | Arquitetura, guias de implementação por equipe, guias de trabalho e design |
| `.claude/` e `.agents/` | Regras e workflows para assistência ao desenvolvimento |

O aplicativo está configurado com orientação em retrato e interface clara.
A configuração de iOS permite uso em tablets. O app já tem navegação com
Expo Router (`src/app/`), cliente HTTP (`src/core/api/`) e outbox local em
SQLite (`src/core/outbox/`). O backend existe em `backend/` e persiste em
PostgreSQL, com Redis e BullMQ para as filas. O que está implementado em cada
camada está descrito em [Estado atual e limites conhecidos](#estado-atual-e-limites-conhecidos).

## Pré-requisitos

- Git para clonar o repositório;
- Node.js 24.x, a partir de 24.3.0, dentro da faixa aceita pelo React Native
  declarado no `package-lock.json` (o backend exige `>=24`, em `backend/package.json`);
- npm para instalar as dependências e executar os scripts;
- para Android, um emulador configurado no Android Studio ou dispositivo
  compatível com o fluxo de desenvolvimento Expo;
- para iOS, macOS com Xcode e simulador, ou dispositivo compatível com o
  fluxo de desenvolvimento Expo;
- para web, um navegador e as dependências web descritas nas
  [pendências atuais](#estado-atual-e-limites-conhecidos).

Confira as ferramentas instaladas:

```bash
git --version
node --version
npm --version
```

## Obter o projeto

Clone o repositório e acesse a pasta raiz:

```bash
git clone https://github.com/GWBR-Technologies/Aprova.AI.git
cd Aprova.AI
```

> Execute os comandos deste documento na raiz do projeto.

## Configuração de ambiente

O aplicativo lê duas variáveis públicas, `EXPO_PUBLIC_API_URL` e
`EXPO_PUBLIC_GOOGLE_CLIENT_ID`, definidas em `.env.example`. Como toda
variável `EXPO_PUBLIC_*` é embutida no bundle, elas nunca recebem segredos.
Chaves de IA, senhas de banco e segredos de token ficam só no servidor. As
variáveis do backend e da infraestrutura estão em
[`docs/VARIAVEIS-DE-AMBIENTE.md`](docs/VARIAVEIS-DE-AMBIENTE.md). As
configurações do Expo ficam em `app.json`, e os scripts e as dependências
ficam em `package.json`.

## Instalação e primeira execução

Instale as dependências respeitando o `package-lock.json` versionado:

```bash
npm ci --legacy-peer-deps
```

Com npm 10 ou 11, `npm ci` sem a opção falha porque o `package.json` e o
`package-lock.json` da raiz não estão sincronizados. O backend não tem esse
problema: dentro de `backend/`, o comando é `npm ci`.

O ponto de entrada é o `expo-router/entry`, declarado em `main` no
`package.json`; as rotas ficam em `src/app/`. Copie `.env.example` para
`.env.local` e preencha `EXPO_PUBLIC_API_URL` (HTTPS, exigido por
`src/core/api/client.ts`) e, para o login com Google,
`EXPO_PUBLIC_GOOGLE_CLIENT_ID`. Inicie o servidor de desenvolvimento:

```bash
npm run start
```

Para abrir uma plataforma específica, use um dos comandos abaixo:

```bash
npm run android
npm run ios
npm run web
```

Cada comando inicia o Expo para a plataforma escolhida; execute apenas o
correspondente ao destino que deseja usar. A versão web também depende da
preparação descrita em [Estado atual e limites conhecidos](#estado-atual-e-limites-conhecidos).

## Backend local

O backend tem `package.json` e `package-lock.json` próprios, em `backend/`.
Para rodar a API e os Workers na sua máquina, use PostgreSQL e Redis do
Compose de desenvolvimento, que sobe só essas duas dependências em `127.0.0.1`:

```bash
docker compose -f infra/compose.dev.yml up -d
cd backend
npm ci
```

Defina as variáveis do backend no shell antes dos comandos abaixo. Os nomes e
o que é obrigatório estão em [`docs/VARIAVEIS-DE-AMBIENTE.md`](docs/VARIAVEIS-DE-AMBIENTE.md).
Os valores são seus; não os versione.

```bash
npm run db:migrate          # aplica as migrações em migrations/ (usa DATABASE_URL)
npm run dev:api             # API com recarga automática (porta PORT, padrão 3000)
npm run start:worker        # Worker de correção e projeções, em outro terminal
npm run start:relay         # relay do outbox, em outro terminal
```

O Worker só consome a fila `essay-correction` quando `AI_PROMPT_VERSION` está
definida. O registro de prompts em `backend/src/infrastructure/ai/prompts/` tem a
versão `enem-v1`; sem a variável, a fila fica sem consumidor. Detalhes, testes e estrutura estão em
[`backend/README.md`](backend/README.md).

## Comandos de desenvolvimento

| Comando | Objetivo |
| --- | --- |
| `npm ci --legacy-peer-deps` | Instalar as dependências da raiz conforme o lockfile (`npm ci` em `backend/`) |
| `npm run start` | Iniciar o servidor de desenvolvimento Expo |
| `npm run android` | Iniciar o Expo e abrir o destino Android |
| `npm run ios` | Iniciar o Expo e abrir o destino iOS |
| `npm run web` | Iniciar o Expo para web |
| `npm run lint` | Executar o ESLint (`expo lint`, com `eslint-config-expo`) |
| `npm run typecheck` | Verificar os tipos (`tsc --noEmit`) |
| `npm test` | Executar os testes (`jest-expo` e Testing Library) |

O build de produção não tem script no `package.json`: ele é feito pelos perfis
do `eas.json` (`development`, `preview` e `production`), mantidos pela
equipe de DevOps. O perfil `development` usa `developmentClient`. Login nativo, SQLite, push e
câmera exigem esse build, não o Expo Go (fonte: `docs/Claude.md`, linha 77).

Os comandos do backend (`npm run typecheck`, `npm run lint`, `npm test`,
`npm run db:generate` e `npm run db:migrate`) rodam dentro de `backend/`.
Veja [`backend/README.md`](backend/README.md).

## Estrutura de arquivos

```text
Aprova.AI/
├── .agents/
│   └── skills/          # Workflows de desenvolvimento para Codex
├── .github/
│   ├── workflows/       # ci, backend-image, promote-production, mobile-build
│   └── dependabot.yml   # Atualizações de dependências, actions e imagens
├── .claude/
│   ├── agents/          # Instruções de revisão e auditoria
│   ├── commands/        # Fluxos de revisão e correção de defeitos
│   ├── hooks/           # Validação de comandos
│   ├── rules/           # Convenções de código, dados e testes
│   └── skills/          # Fluxos de interface e prontidão local
├── assets/              # Ícones e imagens
├── backend/             # API, relay e Workers (package.json e scripts próprios)
│   ├── Dockerfile       # Imagem de produção do backend
│   ├── migrations/      # SQL versionado (drizzle-kit)
│   ├── src/             # domain, application, infrastructure, api, workers, bootstrap
│   └── test/            # Vitest: unitários, API e integração
├── contracts/           # Contrato app <-> backend (comandos, consultas, eventos, auth)
├── docs/                # Arquitetura, guias de implementação (.md e .pdf), guias e design
├── infra/               # Compose, Caddyfile, scripts, systemd e observabilidade (ver infra/README.md)
├── src/
│   ├── app/             # Rotas do Expo Router e layout raiz (providers)
│   ├── components/      # UI compartilhada
│   ├── constants/       # theme.ts (tokens visuais)
│   ├── core/            # Cliente HTTP e sessão, outbox (SQLite), storage, eventos (polling e push)
│   ├── features/        # account, assistant, essay, home, mock-exams, performance, questions e routine
│   └── hooks/           # Hooks e formatadores compartilhados
├── .env.example         # Variáveis públicas esperadas pelo app
├── app.json             # Configuração do Expo
├── eas.json             # Perfis do EAS Build
├── package.json         # Dependências e scripts
├── package-lock.json    # Versões resolvidas das dependências
├── tsconfig.json        # Configuração do TypeScript
├── LICENSE              # Licença MIT
└── README.md
```

## Boas práticas para colaboração

- Use `npm ci --legacy-peer-deps` na raiz (e `npm ci` em `backend/`) em instalações novas, para respeitar as versões do lockfile.
- Mantenha as alterações focadas no requisito solicitado e preserve as
  convenções do código existente.
- Não versione dependências instaladas, arquivos gerados ou credenciais.
- Ao alterar comportamento, valide na plataforma afetada e registre o
  resultado e as limitações da verificação.
- Consulte as instruções de trabalho em `docs/AGENTS.md` e a organização de
  camadas em `docs/ARQUITETURA.md`, conferindo-as com o código e a configuração
  atuais.
- Ao mudar estrutura ou decisões, atualize `docs/ARQUITETURA.md`, este arquivo
  e os guias, e regenere o PDF (`docs/ARQUITETURA.md`, seção 13).
- Siga o padrão de commits do histórico, `(tipo): Frase no passado`.

## Estado atual e limites conhecidos

- **Funcionalidades:** login (Google e Apple), estudo por questões, simulados,
  foco, desempenho, redação por foto, conta, lembretes locais, outbox local e
  consulta periódica. Algumas telas ainda usam dados de exemplo; elas só
  aparecem no build de desenvolvimento (rotas em `DEV_ONLY_ROUTES`, em
  `src/constants/routes.ts`). Por decisão do produto em 27/12/2026, a redação é
  só por foto, com 5 correções por mês, e o servidor usa 5 por padrão
  (`backend/src/bootstrap/api.ts`). O estado do envio da foto está em
  [`docs/IMPLEMENTACAO-FRONTEND.md`](docs/IMPLEMENTACAO-FRONTEND.md), §18.
- **Suporte web:** existe o script `web` e `react-dom` está declarado, mas
  `react-native-web` ainda não está nas dependências.
- **Navegação:** Expo Router, com rotas protegidas pela sessão.
- **Validação:** na raiz existem `npm run lint`, `npm run typecheck` e `npm test`
  (limitado a `src/`); não há teste de ponta a ponta nem verificação em aparelho
  real (TalkBack e VoiceOver) registrada. O `backend/` tem `npm run typecheck`,
  `npm run lint` e `npm test` (execute dentro de `backend/`).
- **Arquitetura:** segundo [`docs/IMPLEMENTACAO-BACKEND.md`](docs/IMPLEMENTACAO-BACKEND.md)
  (§21), os marcos B0 a B5 estão feitos, com B4 sem a chamada real à IA e B5
  sem provas publicadas; B6 está parcial e B7 não foi iniciado. O app usa os
  contratos de `contracts/`. As decisões em aberto estão em
  `docs/ARQUITETURA.md` (seção 14).
- **DevOps:** a camada está implementada no repositório (`infra/`, `.github/`, `backend/Dockerfile` e
  `eas.json`). O estado de cada item, os desvios e o que depende de provisionamento estão em
  `docs/IMPLEMENTACAO-DEVOPS.md`.
- **Design:** identidade registrada em `docs/DESIGN.md`. Poppins e Inter estão
  instaladas (`src/constants/fonts.ts`), mas a conferência em aparelho ainda falta.

## Documentação complementar

- [Arquitetura EDA + CQRS](docs/ARQUITETURA.md) ([PDF](docs/ARQUITETURA.pdf))
- [Implementação Front-End](docs/IMPLEMENTACAO-FRONTEND.md) ([PDF](docs/IMPLEMENTACAO-FRONTEND.pdf))
- [Implementação Back-End](docs/IMPLEMENTACAO-BACKEND.md) ([PDF](docs/IMPLEMENTACAO-BACKEND.pdf))
- [Implementação DevOps](docs/IMPLEMENTACAO-DEVOPS.md) ([PDF](docs/IMPLEMENTACAO-DEVOPS.pdf))
- [Backend: scripts, testes e estrutura](backend/README.md)
- [Variáveis de ambiente](docs/VARIAVEIS-DE-AMBIENTE.md)
- [Instruções compartilhadas do projeto](docs/AGENTS.md)
- [Guia operacional para Claude](docs/Claude.md)
- [Guia do Codex](docs/Codex.md)
- [Preferências locais de desenvolvimento](docs/CLAUDE.local.md)
- [Design](docs/DESIGN.md)
- [Workflows para Codex](.agents/skills/)
- [Regras para Claude](.claude/rules/)

As referências acima descrevem o Aprova.AI; as pendências conhecidas estão em
[Estado atual e limites conhecidos](#estado-atual-e-limites-conhecidos).

## Licença

Este projeto utiliza a [licença MIT](LICENSE).

---

<p align="center">Desenvolvido por <a href="https://github.com/GWBR-Technologies">GWBR Technologies</a>.</p>
