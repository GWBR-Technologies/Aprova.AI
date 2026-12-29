# DESIGN.md — Aprova.AI

Este documento é a referência de design deste repositório. Ele registra as decisões de identidade visual aprovadas e implementadas no código (`src/constants/theme.ts` e `src/components/`), e não autoriza inventar domínio de produto, regra pedagógica, critério de correção ou sistema visual — qualquer lacuna deve ser tratada como pergunta para o usuário.

Fontes da identidade: o documento “Design System — Aprova.Ai” (Claude Docs, `https://claude.ai/artifact/7ABSfSyj4G6TccPjY9pXmd`) e o canvas de telas “Aprova.Ai — Telas” (`https://claude.ai/artifact/PnmSqMpwALfXzYmEY5cvJV`). Este arquivo registra o que o app implementa e onde o código se afasta dessas fontes, com o motivo.

## 1. Produto e Escopo

- Domínio: aplicativo de estudos para o Enem, a Fuvest e outros vestibulares brasileiros, com apoio e correção por IA (GPT 6.1 - Terra). Desenvolvido pela GWBR Technologies.
- Fluxos de negócio iniciais (`docs/ARQUITETURA.md`, §4 e §5): resposta de questões, rotina de estudos, simulados, redação com correção por IA e desempenho.
- A arquitetura exige uma experiência assíncrona: o app confirma o recebimento de imediato (“Redação recebida com sucesso!”, só depois do `202`), mostra o processamento e entrega o resultado depois.
- Personalidade de marca: mentor calmo, direto e factual; foco antes de gamificação; honesto sobre o que ainda não tem dado real (estado vazio verdadeiro, nunca histórico fabricado).

## 2. Cores (`Colors`)

Somente modo claro nesta fase (`userInterfaceStyle: light`). Nenhum hex aparece fora de `theme.ts`; um tom novo entra primeiro nesse arquivo, com uso definido.

| Token | Hex | Uso |
| --- | --- | --- |
| `primary` (Azul Foco) | `#123C52` | Navegação ativa, cabeçalhos, botão primário |
| `primaryPressed` | `#1B5570` | Pressionado do primário |
| `primaryTint` | `#E3EDF1` | Fundo tintado sutil e item pressionado |
| `accent` (Coral Aprovação) | `#FF6B4D` | CTA principal; uso restrito, nunca fundo de tela |
| `accentPressed` | `#E8543A` | Pressionado do CTA e “Ai” do wordmark (logotipo) |
| `onAccent` | `#1B1D21` | Texto e ícone sobre o coral |
| `accentText` | `#B23A22` | Coral escurecido para texto pequeno |
| `accentTint` / `accentBorder` | `#FFF3EE` / `#FFD9C9` | Cards de destaque |
| `surface` / `surfaceRaised` | `#FAFAF7` / `#FFFFFF` | Fundo de tela e cards |
| `border` | `#E2E1DA` | Divisores e contornos |
| `ink` / `inkMuted` | `#1B1D21` / `#5B5F66` | Texto principal e secundário |
| `success`, `warning`, `error` | `#1E8E5A`, `#C97B0A`, `#C6392B` | Semânticas (bordas de `Banner`) |
| `successText`, `warningText`, `errorText` | `#17744A`, `#8F5600`, `#B02F22` | Variantes para texto pequeno |
| `disabledSurface` | `#E9E8E2` | Fundo de botão desabilitado |
| `successTint`, `warningTint`, `errorTint`, `neutralTint` | ver `theme.ts` | Fundo de etiquetas e avisos |
| `onPrimaryMuted`, `onPrimaryOverlay`, `onPrimaryTrack`, `successOnPrimary`, `brandDeep`, `accentOverlay`, `confettiGold`, `highlight` | ver `theme.ts` | Elementos sobre o azul primário, comemoração e marcação de texto |
| `voice*` | ver `theme.ts` | Tela de voz do assistente, a única escura |

Divergências do Design System, por contraste (WCAG AA, 4,5:1, verificado em `src/constants/theme.test.ts`):

- Texto branco sobre o coral `#FF6B4D` tem cerca de 2,8:1 e falha. O botão `accent` usa texto `ink`. O canvas mostra texto branco; o próprio Design System pede validar essa combinação.
- `success` e `warning` não atingem 4,5:1 como texto pequeno sobre superfície clara; por isso existem as variantes `*Text`, que escurecem o mesmo matiz. Precisam de aprovação do design.

Cores por vestibular (`Vestibulares`): Enem `#1351B4`, Unicamp `#E2231A` e “Outros” `#266897` com texto branco; Fuvest `#1CADEA` com texto escuro, porque o branco não passa em contraste. O Design System lista outros tons para a Fuvest; o app usa uma cor por vestibular.

## 3. Espaçamento, Raios e Elevação

- `Spacing` (base 4): `half=2`, `one=4`, `two=8`, `three=16`, `four=24`, `five=32`, `six=64`. Margem lateral das telas: `ScreenPadding=20`; largura útil máxima: `MaxContentWidth=640`.
- `Radius`: `sm=6`, `md=10`, `lg=16`, `pill=9999`.
- Elevação em dois níveis: padrão sem sombra (separação por cor de fundo e borda de 1 px) e `Elevation.floating` só em elementos que flutuam (botão central da barra de abas, botões de iniciar dos cronômetros). Sem cards dentro de cards.
- `FocusOutline` é o contorno de foco visível de todo controle próprio.

## 4. Tipografia

Poppins nos títulos e Inter no corpo, como no Design System (instalação aprovada em 27/12/2026). Os arquivos são carregados em `src/constants/fonts.ts`, um módulo por peso, e o app só abre depois deles; se uma fonte falhar, abre com a do sistema. Cada peso é uma família própria em `Fonts`: não use `fontWeight`, porque no Android ele não troca o arquivo de uma fonte carregada pelo app.

`display`, `number` e `timer` usam Inter, e não Poppins: a Poppins não tem algarismos de largura fixa, e o cronômetro mudaria de largura a cada segundo. Nos títulos em Poppins a entrelinha é de pelo menos 1,25 do corpo, para não cortar o acento das maiúsculas (coberto por teste); quem mudar `fontSize` num título precisa mudar `lineHeight` junto.

Variantes de `Typography` (tamanho/peso): `title` 28/700 (entrelinha 36), `section` 20/600, `screenTitle` 18/700, `subsection` 15/700, `body` 16/400, `bodyStrong` 16/600, `reading` 16/400 com entrelinha 26, `label` 13/600, `caption` 13/500, `tiny` 11/500, `tag` 11/700, `button` 16/600, `display` 36, `number` 20 e `timer` 52 (números tabulares). O layout não desliga `allowFontScaling`.

## 5. Componentes (`src/components/`)

| Componente | Uso e estados cobertos |
| --- | --- |
| `Screen` | Área segura, cabeçalho e rodapé fixos, rolagem, largura útil máxima, faixa de offline |
| `ScreenHeader` | Título com ícone opcional, voltar ou fechar e ação à direita |
| `AppText` | Variantes de `Typography` e tons; títulos com papel `header` |
| `Button` | Variantes `primary`, `accent`, `outline`, `tonal` e `success`, tamanhos `lg` e `sm`; pressionado, foco visível, desabilitado com motivo em texto, carregando (ignora toque duplo); alvo mínimo 44 pt (iOS) e 48 dp (Android) |
| `IconButton` | Botão só de ícone com rótulo acessível e alvo mínimo |
| `Card`, `ListRow`, `IconChip`, `Chip`, `StatBox`, `EmptyState` | Blocos de conteúdo, linhas de lista, etiquetas (com `centered` nos cronômetros) e estado vazio |
| `FilterPills`, `Segmented`, `Stepper`, `Toggle` | Escolhas e ajustes, com estado anunciado |
| `ProgressBar`, `Ring`, `LineChart` | Gráficos próprios sobre `react-native-svg`; o valor também aparece em texto |
| `Banner`, `OfflineBanner`, `Notice` | Avisos; o estado é dito em texto. `Notice` é a ressalva obrigatória de respostas de IA |
| `OfflineNotice` | Aviso discreto no lugar do que o modo offline esconde |
| `ListenButton` | Ouvir e parar, com a voz do aparelho em português (`useReadAloud` e `expo-speech`); uma leitura por vez, interrompida ao sair da tela |
| `ContentBlocks` | Enunciado, alternativas, explicação e textos de apoio: texto corrido e imagens do servidor, com a descrição como nome acessível e no lugar da imagem que não puder ser baixada |
| `QuestionOptions` | Alternativas de uma questão, como grupo de opções. Depois de confirmada, certo e errado aparecem com ícone e texto, além da cor |
| `Brand` | Monograma (a marca em vetor), wordmark e crédito da GWBR Technologies |
| `TabBar` | Cinco destinos, com o Início no centro e elevado |

Ícones: `lucide-react-native`, sempre importados de `src/components/icons.ts`, que traz um módulo por ícone (o índice da biblioteca leva todos para o app, e o lint recusa esse import). Não use outra família nem emoji no lugar de ícone.

**A marca.** Um “A” próprio, de perna esquerda fina e direita grossa, cruzado pelo visto do corretor em coral (`accent`), sobre `Colors.primary`. Os traços estão em `src/components/brand-mark.ts`, num quadro de 1024: o `Monogram` os desenha com `react-native-svg`, e os PNG de `assets/` são exportações deles. No Android o desenho entra a 68% e recentrado, para caber no círculo de segurança de 66 dp; no monocromático, a folga em volta do visto é um furo no “A”. O PNG do iOS não tem transparência.

**Abertura e nome no aparelho.** Sob o ícone, o app se chama “Aprova.AI” (`name` no `app.json`; `slug`, `scheme` e identificador não mudam). A abertura é nativa (`expo-splash-screen`): a marca, em `assets/splash-icon.png`, sobre `Colors.primary`, e só some quando a sessão e as fontes estão prontas (`use-splash-screen`). No Android 12 em diante o sistema recorta a imagem num círculo, então o desenho fica dentro dele. Em tudo o que o aluno vê, a grafia é “Aprova.AI” (o logotipo do Design System escreve “Ai”), e o leitor de tela diz “Aprova ponto A I”.

## 6. Navegação

Expo Router, com rotas protegidas pela sessão. `src/constants/routes.ts` lista cada rota e o teste confere que todo arquivo de `src/app` está registrado uma vez.

- Deslogado: `login`.
- Logado: cinco abas, na ordem Estudo, Simulados, Início, Redação e Perfil; telas empilhadas de redação (`redacao/nova` para escolher o tema, `redacao/tema/[themeId]` com a proposta, `redacao/foto` e `redacao/[essayId]`), de questões e simulados (`treino`, `simulado/[paperId]`, `simulado/andamento` e `simulado/resultado/[mockExamId]`), de foco (métodos, Pomodoro, configuração, 52/17 e Flowtime) e de perfil de estudo (questionário, objetivo de nota e cronograma); `desempenho`, aberta pelo Início; `fila-revisao`, aberta pelo Estudo e pelo desempenho; `avisos` (lembretes e avisos), aberta por Configurações e pelo cronograma; `relatar`, aberta pelo treino, pela revisão, pelo resultado do simulado e por Configurações; `paywall` (planos), aberta por Configurações e pela redação de quem não é Premium; e `uso-de-ia` e `excluir-conta`, abertas por Configurações.
- Só em desenvolvimento (`__DEV__`): revisão de conteúdo, resultado de redação, conquistas, compartilhar e os dois assistentes. Essas telas não têm backend nem conteúdo aprovado; no aplicativo publicado a rota não existe. Conquistas e compartilhamento não têm entrada em nenhuma tela, nem em desenvolvimento, enquanto XP e conquistas não tiverem regras.

Onde a produção não tem dados (um vestibular sem prova publicada em Estudo e Simulados, por exemplo), aparece o estado vazio ou a entrada é escondida. O Início mostra a sequência de dias real e os atalhos para o que já funciona, sem nome, XP ou notas de exemplo; com o ambiente de teste local configurado, a build de desenvolvimento também mostra essa versão. Os valores de exemplo ficam em `src/mocks/` e só são desenhados em rotas de desenvolvimento ou quando a tela recebe `preview={__DEV__}`.

## 7. Estados Assíncronos da Interface

**Modo offline** (spec de questões no app, §4). A regra é uma: sem conexão, aparece o que está guardado no aparelho, e o que depende do servidor some, com um `OfflineNotice` no lugar. A faixa `OfflineBanner` continua avisando que o que for feito segue quando a internet voltar.

- **Funciona:** treino e assuntos sem as questões com imagem; simulado em andamento e provas sem imagem; métodos de foco (sem os totais do dia); cronograma e perfil de estudo, pela cópia da última resposta; lembretes já agendados; botão Ouvir.
- **Some:** login; plano, compra e restauração da assinatura, uso de IA e exclusão de conta; temas, envio novo, histórico e resultado de redação (o que está na fila aparece como pendente); resultados de simulados já enviados; links externos, como a prova oficial.

Os estados de um comando (`queued-locally`, `sending`, `received`, `processing`, `completed`, `failed`) e a regra de `asOf` estão em `docs/ARQUITETURA.md` (§9) e `docs/IMPLEMENTACAO-FRONTEND.md` (§6.5 e §12.2). Cada estado tem texto próprio em `src/features/essay/ui/essay-messages.ts`; a confirmação de recebimento só aparece depois do `202`.

## 8. Acessibilidade

- Alvos de toque de pelo menos 44 × 44 pt (iOS) e 48 × 48 dp (Android).
- Contraste WCAG AA, conferido por teste automatizado para os pares de `Colors` em uso.
- Nenhum estado depende só de cor, ícone, animação ou gesto: todo estado traz rótulo de texto.
- Rótulos e papéis acessíveis, `accessibilityState` (`disabled`, `busy`) e anúncio das mudanças assíncronas com `AccessibilityInfo.announceForAccessibility`, sem repetir.
- Foco visível na web e ordem de leitura coerente.
- **Fonte ampliada:** o texto segue o tamanho do aparelho. Limitam o crescimento só os rótulos das abas (1,3), o título do cabeçalho (1,6) e os números grandes, `display` e `timer` (1,3). A partir de 1,3 (`useLargeText`), o que fica lado a lado passa a ficar um embaixo do outro.
- **Movimento:** o app não tem animação própria; as transições de tela seguem o ajuste do aparelho.
- Pendente: conferência com TalkBack e VoiceOver em aparelho real (guia Front-End, §11.4).

## 9. Divergências do canvas em relação à arquitetura

| Tela do canvas | Mostra | Arquitetura ou produto | Tratamento |
| --- | --- | --- | --- |
| Login | E-mail e senha, “Esqueci minha senha” e “Criar conta gratuita” | Login com Google e Apple, sem senha (proposta P1) | Decidido pelo produto (02/11/2026): só Google e Apple. Cadastro e recuperação de senha não serão implementados, porque exigiriam um banco remoto de credenciais. Os termos de uso não são citados enquanto não existirem |
| Redação, envio | Foto da folha manuscrita | Só foto (decisão de 27/12/2026) | O editor de texto saiu. O aluno escolhe o tema, lê a proposta, fotografa até 4 páginas e envia |
| Redação, tema | Não desenha a escolha | Os temas vêm de provas anteriores; só o Enem tem correção | Lista de temas e tela da proposta, com instruções, textos de apoio, crédito e a prova oficial. As imagens vêm do servidor; sem o arquivo, aparece a descrição |
| Redação, resultado | Variação contra a redação anterior e competência forte a partir de 180 | A consulta não traz a variação; 180 não existe na escala | A variação só aparece na prévia; o corte passou a 160. O resultado real mostra também a transcrição, o motivo da nota zero e os dois avisos |
| Redação, uso de IA | Não desenha o aceite | Aceite explícito antes da primeira foto | Tela própria antes da câmera, com texto provisório marcado como tal; o texto definitivo é do produto e do jurídico |
| Planos | “Redações ilimitadas”, preço de exemplo, XP em dobro, sem anúncios e revisão humana | O Premium tem 5 correções por mês; o preço é R$ 39,99 por mês ou R$ 407,90 por ano, 15% a menos (decisão de 28/12/2026). XP, anúncios e corretor humano não existem | A tela lista a correção de redação por IA e a evolução das notas. No anual, o total do ano fica em destaque, com o equivalente mensal menor. O preço vem da loja; sem a chave da loja, aparecem os preços de referência e a assinatura fica desativada |
| Revogar o uso de IA | Não desenha | A especificação de privacidade prevê a revogação | Configurações mostra a situação; a tela revoga com confirmação e diz que novas redações ficam bloqueadas até outro aceite e que as que aguardam correção são interrompidas |
| Excluir a conta | Não desenha | As lojas exigem a exclusão dentro do app | Tela própria com o que se perde, a assinatura (que não é cancelada pela exclusão, com o atalho para a loja), o que fica por um tempo e, para quem usa a Apple, como retirar o acesso; o botão exige a confirmação e conexão |
| Configurações | Nome, e-mail, notificações, lembrete, termos e ajuda | A API não guarda nome nem e-mail; termos e ajuda não têm destino | Omitidos. Aparecem plano, cota, perfil de estudo, “Lembretes e avisos” e sair da conta |
| Métodos de foco | “Seu progresso e XP contam do mesmo jeito” e “XP ganho hoje” | Sessões são salvas; XP não tem regra definida | Frase removida; os totais de hoje vêm do servidor, com a maior sessão no lugar do XP |
| Questionário inicial | “Montar minha Home” e promessa de priorizar conteúdo | Não há regra de personalização | O botão é “Salvar respostas” e os textos de ajuda não prometem efeito. Abre por Configurações, não no primeiro acesso |
| Cronograma | “Vamos te lembrar nesses horários” e “Adicionar” com bloco pronto | O aviso é opcional e começa desligado | A frase virou a linha “Lembretes e avisos”, onde o aluno liga o aviso; “Adicionar” abre um formulário (nome, horário, duração, dias e vestibular), que o canvas não desenha |
| Relatar um problema | Não desenha | O produto pediu um botão que envie o relato do aluno (28/12/2026) | Botão na questão do treino e da revisão, bandeira em cada questão errada do resultado do simulado e “Enviar feedback” em Configurações. Motivos fechados e texto de até 500 caracteres, sem dados pessoais. Durante o simulado, não aparece |
| Lembretes e avisos | Não desenha a tela | Só avisa quem pedir | Duas chaves, desligadas: blocos do cronograma e fim das fases do cronômetro. A permissão do aparelho só é pedida ao ligar; negada, a tela leva aos ajustes |
| Objetivo de nota | Estimativa atual e distância até o objetivo | Não há contrato de estimativa | Só em desenvolvimento. Sem objetivo salvo, o contador mostra “—” até o primeiro toque |
| Resultado do simulado | “712 de 1000 pontos estimados”, a variação e “Onde focar” | Sem os parâmetros oficiais não há nota (decisão de 27/12/2026); o resultado não traz tema | Mostra acertos no total e por área, o tempo, as anuladas e as erradas ou em branco |
| Simulado do Enem | Começa direto | As provas com inglês e espanhol exigem a escolha, e as imagens precisam estar no aparelho antes do cronômetro | Uma tela antes da prova pergunta a língua e mostra o progresso do download. Há um simulado em andamento por vez |
| Simulado em andamento | Tempo restante no cartão | O andamento é só do aparelho | O cartão mostra quantas questões foram respondidas; o tempo aparece dentro da prova. Passado o limite, a tela avisa e não bloqueia |
| Estudo | Matéria atual, acertos por tema e total respondido | Os acertos ficam na tela de desempenho | Filtros de vestibular e área, a lista de temas e a entrada da revisão de erros, com as vencidas do dia |
| Fila de revisão | Título com o assunto e filtro por matéria | A prova oficial nem sempre traz a matéria | Cada item tem a matéria, ou a área, e o número da questão; o filtro é por área. Revisão em 1, 3 e 7 dias |
| Desempenho | Não desenha a tela | Só contagens e notas já dadas | Acertos por área e matéria, simulados, redações com a ressalva da IA e tempo de foco em barras, sem nota estimada |
| Depois da questão | Comemoração com XP e sequência | XP e sequência não têm regra | Removida: aparecem certo ou errado, a alternativa certa e a explicação, quando houver |
| Questão | Matéria e explicação sempre presentes | A prova oficial não as traz; são opcionais | A tela esconde o que a questão não tiver |
| Crédito das provas | Não desenha | A licença do Enem (CC BY-ND 3.0) pede o crédito e o link da licença | Treino, revisão, proposta de redação e o começo e o resultado do simulado mostram o crédito, a prova oficial e a licença; durante o simulado, só o crédito com o nome da licença. Sem conexão, os links somem |
| Figuras das questões | Não desenha | As figuras são recortes da prova, de uma fração de poucos pixels a um gráfico largo | Cada figura aparece no tamanho dela na prova, até a largura da tela, e cresce com a fonte ampliada |
| Modo offline | Não desenha | O texto das questões fica no app e as imagens vêm pela API | Questão ou prova com imagem não aparece sem conexão, e a tela diz que há itens escondidos |
| Sequência no Início | Dias seguidos e a semana de segunda a domingo | O servidor informa os 7 dias terminados hoje, e um dia conta com 5 questões, 15 min de foco, um simulado corrigido ou uma redação enviada | O cartão mostra os 7 dias terminados hoje, com hoje por último, e a dica do que falta. Sem conexão, soma a última cópia ao que o aparelho ainda não enviou; sem cópia, avisa que aparece com internet |
| Todas as telas com números | Notas, XP, desempenho | Sem contrato nem regra pedagógica | Só em desenvolvimento, com dados de `src/mocks/` |

## 10. Biblioteca de componentes

O Design System cita o Gluestack UI v5. O app usa React Native com `StyleSheet` e os componentes acima: a biblioteca não foi aprovada como dependência e não está instalada. Adotá-la exige aprovação e adaptação aos tokens deste documento.

## 11. Contrato de Implementação

- Reutilize `theme.ts` e `src/components/` antes de criar um primitivo novo.
- No aplicativo publicado, nenhuma tela mostra dados fictícios de questões, notas, desempenho ou correções. Exemplos ficam em `src/mocks/` e só aparecem com `__DEV__`.
- Qualquer necessidade fora do escopo exige pedir direção antes de inventar comportamento (`docs/AGENTS.md`).
- Use `docs/DesignIA_Regras.md` como checklist contra aparência genérica.

## 12. Checklist de Aceitação

- [x] Cores, espaçamento e raios vêm de `src/constants/theme.ts`, sem valores soltos por tela.
- [x] Estados assíncronos de comando e consulta cobertos na redação.
- [x] No aplicativo publicado nenhuma tela mostra dados fictícios (coberto por testes).
- [x] Fontes Poppins e Inter instaladas (falta conferir em aparelho).
- [ ] Conferência com TalkBack e VoiceOver em aparelho real.
- [ ] Variantes `accentText`, `successText`, `warningText` e `errorText` aprovadas pelo design.
