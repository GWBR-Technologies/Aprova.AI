# App completo na sua máquina

Sobe banco, fila, API, relay, Worker, armazenamento, IA simulada e um login de teste, carrega as provas do Enem e abre
o app no simulador. Não usa conta, chave nem serviço real, e nada daqui entra na imagem de produção.

## Antes da primeira vez (macOS)

1. **Homebrew**, se ainda não tiver: https://brew.sh
2. **Node 24 e CocoaPods:** `brew install node@24 cocoapods`
3. **Banco e fila**, um dos dois: Docker Desktop aberto, ou `brew install postgresql@18 redis` (não precisa iniciar
   nenhum deles).
4. **Xcode 26.4 a 26.6**, de https://developer.apple.com/download/all. Abra uma vez para ele terminar a instalação, e baixe
   o simulador com `xcodebuild -downloadPlatform iOS`. O 27, da App Store, também é aceito, mas ainda não foi confirmado
   num Mac. Em alguns, o [Expo não reconhece o simulador do 27.2](https://github.com/expo/expo/issues/52721): o comando
   percebe e avisa antes do build. Com os dois instalados, para usar o 26, ponha
   `DEVELOPER_DIR=/Applications/Xcode-26.app/Contents/Developer` antes dos comandos.
5. **Acervo do Enem:** `pacote-enem.json`, `imagens.tar.gz` e `banco-local.dump` na pasta Downloads, ou em
   `Downloads/acervo-enem`. Eles não estão no repositório, que é público. Se o Safari abrir o `imagens.tar.gz` sozinho
   e deixar só `imagens.tar`, serve do mesmo jeito.

O Xcode, o simulador e o build ocupam vários gigabytes: confira o espaço livre antes de começar.

## Rodar

Na raiz do repositório:

```bash
./infra/dev/app.sh conferir   # diz o que falta, sem mudar nada
./infra/dev/app.sh            # sobe tudo e abre o app no simulador do iPhone
```

Na primeira vez, ele instala as bibliotecas e compila o app, o que leva de 10 a 30 minutos. Nas outras, é rápido.
Deu certo quando aparecem estas duas linhas:

```
SERVIDOR NO AR em http://127.0.0.1:38080
APP ABERTO no simulador. Toque em "Entrar como aluno de teste".
```

A conta de teste já tem Premium.

| Comando | O que faz |
| --- | --- |
| `./infra/dev/app.sh --android` | O mesmo, no emulador do Android já aberto |
| `./infra/dev/app.sh servidor` | Sobe só o servidor |
| `./infra/dev/app.sh situacao` | Mostra o que está no ar |
| `./infra/dev/app.sh relatos` | Mostra os problemas relatados pelo app |
| `./infra/dev/app.sh parar` | Para tudo e guarda os dados |
| `./infra/dev/app.sh limpar` | Para tudo e apaga as contas, respostas e redações de teste |

`--acervo /caminho` indica outra pasta para os três arquivos. Tudo continua no ar, mesmo com o
Terminal fechado, até o `parar`. Rodar o comando de novo reinicia o servidor com o código atual e guarda os dados.

## O que não é de verdade

- **Notas e transcrições da redação** são inventadas. Nenhuma foto sai da máquina.
- **Login:** só o botão de teste funciona. Google e Apple pedem as contas do projeto.
- **Compra do Premium:** a loja não está ligada; a conta de teste recebe o Premium direto no banco.
- **Aviso push** não chega. Os lembretes locais funcionam.
- **Celular de verdade** não alcança este servidor: os endereços só valem no simulador e no emulador.

## Se der errado

| O que aparece | O que fazer |
| --- | --- |
| `Falta o Node 24` ou uma linha `FALTA` | Rode o comando que a própria mensagem mostra e tente de novo |
| `Faltam arquivos do acervo` | Baixe os três para a mesma pasta, com os nomes originais |
| `está incompleto ou é de outra versão` | Baixe esse arquivo de novo |
| `A porta ... já está em uso` | Feche o programa citado e rode de novo |
| `Da outra vez foi usado o Docker` | Abra o Docker Desktop e espere ele ficar pronto |
| `não subiu. Fim do registro dele` | O motivo está nas linhas abaixo da mensagem; o registro inteiro está em `infra/dev/.local/registros/` |
| `O Expo ainda não reconhece o simulador` | Use o Xcode 26, ao lado do 27, como a mensagem mostra |
| `a pasta ios/ não corresponde a esta versão do app` | `./infra/dev/app.sh --refazer-nativo` |
| `APP NÃO ABRIU: ele foi instalado, mas não carregou` | Toque no ícone do aprovaAi no simulador. Se o iPhone perguntar se pode abrir, toque em Abrir |
| `APP NÃO ABRIU: o build falhou` | O servidor continua no ar. Copie as últimas linhas do erro; quase sempre é o Xcode ou o CocoaPods |
| O macOS pergunta se o `node` aceita conexões | Tanto faz: o simulador funciona com "Negar" |
| O app pede login de novo depois do `limpar` | É o esperado: a conta antiga foi apagada. Entre outra vez |
| A conta perdeu o Premium depois de excluir a conta no app | Rode `./infra/dev/app.sh servidor`: ele recria a conta |

## Como funciona

- `app.sh` acha o Node 24, e `app.mjs` faz o resto. Os dados ficam em `infra/dev/.local/`, fora do Git, e no Docker,
  quando ele é usado.
- Os três arquivos do acervo são conferidos por SHA-256. Um acervo novo pede a troca dos resumos em `app.mjs`.
- O emissor de login e o armazenamento são os de [`infra/e2e`](../e2e/README.md), só em `127.0.0.1`.
- `apoio/login-local.mjs` troca, só neste ambiente, o endereço das chaves de login do Google e da Apple. A API confere o
  token como em produção. O arquivo recusa rodar fora de desenvolvimento ou com o banco em outra máquina.
- As variáveis do terminal não passam para o servidor, então uma chave real exportada nele não é usada.
- Portas: 38080 (API), 34020 (login), 34010 (IA), 39000 (armazenamento), 35432 (Postgres), 36379 (Redis) e
  8081 (empacotador do app).
