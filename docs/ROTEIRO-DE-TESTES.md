# Roteiro de teste em aparelho

Este roteiro ensina como testar o Aprova.AI em um iPhone e em um Android, sem precisar saber programar. Siga os passos na ordem. Em cada passo, compare o que aconteceu com o **resultado esperado** e marque **Ok** ou **Falhou**. Se algo falhar, escreva na coluna **Anotação** o que você viu, em poucas palavras. Se puder, tire uma foto da tela.

As mensagens entre aspas são o texto exato que o app mostra. Se o texto for diferente, anote isso também.

As seções 8 a 13 são as novas desta versão: modo offline, desempenho, revisão de erros, lembretes, fonte ampliada, feedback e planos.

## Antes de começar

- **Versão do app:** instale o build de teste (preview) enviado pela equipe. Não use o build de desenvolvimento: ele mostra telas com dados de exemplo, que não são reais.
- **Aparelhos:** um iPhone e um Android. O botão "Continuar com Apple" só aparece no iPhone.
- **Conta:** use uma conta de teste, entrando com Google (e com Apple, no iPhone). Não use a sua conta pessoal de estudo. O último passo do roteiro exclui essa conta.
- **Internet:** comece com Wi-Fi. Os passos marcados como "sem internet" pedem para desligar o Wi-Fi e os dados móveis, e depois ligar de novo.
- **Permissões:** o app pede acesso à câmera, para fotografar a redação, e pode pedir permissão para avisos. Aceite quando o passo pedir e recuse quando o passo pedir para recusar.
- **Servidor:** as telas que buscam dados precisam do servidor de teste. Se ele estiver fora do ar, o app mostra uma mensagem de erro. Isso é um resultado a anotar, não um erro do seu teste.
- **Fora deste roteiro:** assistente de texto e de voz, conquistas, compartilhar e revisão de conteúdo. Essas telas só existem no build de desenvolvimento e ainda não têm dados reais. A revisão de erros faz parte do roteiro (seção 9). A tela de planos (seção 13) vem da branch `feat/assinaturaPremium`, ainda não na `development`. A compra e a restauração do Premium não são testadas aqui.

## 1. Entrada e conta

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 1.1 | Abra o app sem estar logado. | Aparece a tela "Bem-vindo", com o texto "Continue de onde parou nos seus estudos para o vestibular.", o botão "Continuar com Google" e, no iPhone, "Continuar com Apple". | ☐ Ok ☐ Falhou | |
| 1.2 | Toque em "Continuar com Google" e escolha a conta de teste. | O app abre na tela Início. | ☐ Ok ☐ Falhou | |
| 1.3 | Vá em Perfil, toque em "Sair da conta" e confirme. | Você volta para a tela "Bem-vindo". Se houver envios que ainda não foram enviados, aparece "Há envios pendentes". Escolha "Continuar logado" para cancelar a saída. | ☐ Ok ☐ Falhou | |
| 1.4 | (Só iPhone) Toque em "Continuar com Apple" e entre com a conta de teste. | O app abre na tela Início. | ☐ Ok ☐ Falhou | |
| 1.5 | Feche o app por completo e abra de novo. | Você continua logado e vai direto para o Início, sem pedir login. | ☐ Ok ☐ Falhou | |
| 1.6 | Vá em Perfil, toque em "Vestibular principal" e responda as quatro perguntas: "Qual vestibular você está priorizando agora?", "Quando é a sua prova?", "Quanto tempo você consegue estudar por dia?" e "Em qual área você sente mais dificuldade?". Toque em "Continuar" em cada uma e, na última, em "Salvar respostas". | Depois de salvar, volta para o Perfil e a linha "Vestibular principal" mostra o vestibular escolhido. Se não salvar, aparece "Não foi possível salvar suas respostas. Tente de novo." | ☐ Ok ☐ Falhou | |

## 2. Início

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 2.1 | Abra a aba Início, no centro da barra de baixo. | Aparece uma saudação que muda conforme a hora: "Bom dia", "Boa tarde" ou "Boa noite". Há os cartões "Iniciar sessão de foco" (Pomodoro, 52/17 ou Flowtime), "Redação" e "Desempenho". | ☐ Ok ☐ Falhou | |
| 2.2 | Toque em "Iniciar sessão de foco". | Abre a tela "Métodos de estudo". | ☐ Ok ☐ Falhou | |
| 2.3 | Volte e toque no cartão "Redação". | Abre a aba Redação. | ☐ Ok ☐ Falhou | |
| 2.4 | Volte ao Início e toque no ícone de pessoa, no canto superior direito. | Abre a aba Perfil. | ☐ Ok ☐ Falhou | |
| 2.5 | Toque em cada item da barra de baixo: Estudo, Simulados, Início, Redação e Perfil. | Cada aba abre a sua tela e o item selecionado fica destacado. | ☐ Ok ☐ Falhou | |

## 3. Estudo

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 3.1 | Abra a aba Estudo. | Aparecem os filtros de vestibular (Enem, Fuvest, Unicamp e Outros), a seção "Treinar questões", com o texto "Questões de provas anteriores, com o gabarito oficial.", o botão "Começar o treino" e a seção "Por tema". | ☐ Ok ☐ Falhou | |
| 3.2 | Escolha uma área nos filtros: Linguagens, Matemática, Natureza ou Humanas. Depois escolha "Todas". | O filtro muda de cor. Ao tocar em "Começar o treino", as questões são só dessa área. | ☐ Ok ☐ Falhou | |
| 3.3 | Toque em "Começar o treino". | Abre a tela de questões, com o enunciado e as alternativas. O botão "Confirmar resposta" fica desativado. | ☐ Ok ☐ Falhou | |
| 3.4 | Escolha uma alternativa e toque em "Confirmar resposta". | Aparece "Resposta correta." (verde) ou "Resposta incorreta. A certa é a X." (vermelho), com a letra da alternativa certa. | ☐ Ok ☐ Falhou | |
| 3.5 | Toque em "Abrir a prova oficial". | Abre o endereço da prova oficial no navegador do aparelho. | ☐ Ok ☐ Falhou | |
| 3.6 | Toque em "Próxima questão" e continue até o fim das questões do filtro. | Aparece "Fim das questões", com o texto "Você viu todas as questões disponíveis para este filtro." Se o filtro não tiver questões, aparece "Nenhuma questão publicada". | ☐ Ok ☐ Falhou | |
| 3.7 | Volte a Estudo e toque em um tema da seção "Por tema". | Abre o treino só com as questões daquele tema. | ☐ Ok ☐ Falhou | |
| 3.8 | (Sem internet) Desligue a internet e abra a aba Estudo. Depois toque em "Começar o treino". | Aparece a faixa "Sem conexão. Suas ações serão enviadas quando houver internet.". Em "Por tema", aparece "Alguns temas precisam de internet e estão escondidos.". No treino, as questões guardadas no aparelho aparecem. Se não houver nenhuma, aparece "Sem questões sem conexão", com "As questões que faltam precisam de internet.". | ☐ Ok ☐ Falhou | |
| 3.9 | (Com a internet ligada de novo) Responda uma questão, desligue a internet e responda a próxima. | A correção aparece na hora e nenhuma mensagem de erro aparece. Quando a internet voltar, a resposta é enviada sozinha. Se aparecer "Não foi possível guardar esta resposta no seu histórico.", anote. | ☐ Ok ☐ Falhou | |

## 4. Simulados

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 4.1 | Abra a aba Simulados. | Aparecem o título "Simulados", a seção "Provas" e a seção "Seus resultados". Se não houver provas, aparece "Ainda não há provas publicadas neste vestibular." | ☐ Ok ☐ Falhou | |
| 4.2 | Toque em "Fazer este simulado" em uma prova. | Abre a tela da prova. Se houver mais de uma língua estrangeira, aparece a seção "Língua estrangeira". O botão "Começar o simulado" fica desativado com a dica "Escolha a língua estrangeira." até você escolher uma. | ☐ Ok ☐ Falhou | |
| 4.3 | Escolha a língua, se a prova pedir, e toque em "Começar o simulado". | Se a prova tiver imagens, aparece "Baixando imagens: X de Y". Depois abre a primeira questão e o cronômetro começa. | ☐ Ok ☐ Falhou | |
| 4.4 | (Sem internet) Desligue a internet, volte à aba Simulados e abra uma prova que tenha imagens. | Na tela da prova, o botão "Começar o simulado" fica desativado, com a dica "Esta prova tem imagens e só começa com internet.". Na lista, aparece "Algumas provas precisam de internet e estão escondidas.". | ☐ Ok ☐ Falhou | |
| 4.5 | Na prova, responda algumas questões e use "Próxima" e "Anterior". Toque em "Todas as questões". | A barra "Questões respondidas" anda conforme você responde. A lista mostra cada questão como respondida ou em branco. | ☐ Ok ☐ Falhou | |
| 4.6 | Toque na seta de voltar e depois na aba Simulados. | Aparece a faixa "EM ANDAMENTO" com o botão "Continuar o simulado". Ao tocar nele, as respostas que você marcou continuam lá. | ☐ Ok ☐ Falhou | |
| 4.7 | Com um simulado em andamento, toque em "Fazer este simulado" em outra prova. | Aparece "Você já tem um simulado em andamento", com "Continuar o simulado" e "Descartar e escolher outro". | ☐ Ok ☐ Falhou | |
| 4.8 | Toque em "Descartar e escolher outro". Na pergunta "Descartar o simulado em andamento?", escolha "Manter". | Nada muda: o simulado em andamento continua salvo. | ☐ Ok ☐ Falhou | |
| 4.9 | Com questões em branco, toque em "Finalizar o simulado". | Aparece "Finalizar o simulado?", com o número de questões em branco e o aviso "Depois de finalizar, não dá para voltar." Escolha "Continuar a prova" para voltar sem finalizar. | ☐ Ok ☐ Falhou | |
| 4.10 | Toque em "Finalizar o simulado" de novo e confirme com "Finalizar". | Aparece "Corrigindo suas respostas. Você pode sair desta tela e voltar depois." Depois aparece o resultado, com o nome da prova, "Por área" e "Erradas e em branco". Se houver questões anuladas, aparece "Questões anuladas". | ☐ Ok ☐ Falhou | |
| 4.11 | (Sem internet) Finalize um simulado com a internet desligada. | Aparece "Simulado guardado no aparelho. Ele é enviado e corrigido quando houver conexão." Com a internet de volta, o resultado aparece em "Seus resultados". | ☐ Ok ☐ Falhou | |
| 4.12 | Toque em "Voltar aos simulados" na tela de resultado. Depois toque em um item de "Seus resultados". | Volta para a aba Simulados. O item abre o resultado daquele simulado. | ☐ Ok ☐ Falhou | |
| 4.13 | (Opcional, pode levar muito tempo) Deixe uma prova com tempo acabar. | Aparece "O tempo da prova acabou. Você ainda pode terminar e finalizar." A prova continua aberta até você finalizar. | ☐ Ok ☐ Falhou | |

## 5. Redação

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 5.1 | Abra a aba Redação. | Aparece "Suas redações" e o botão "Nova". Se você ainda não enviou nenhuma, aparece "Nenhuma redação por aqui", com o botão "Enviar primeira redação". | ☐ Ok ☐ Falhou | |
| 5.2 | Toque em "Nova" (ou em "Enviar primeira redação"). | Aparece "Carregando seu plano…" e depois a tela "Nova redação", com "Escolha o tema" e a lista de temas. Se não houver temas, aparece "Nenhum tema publicado". | ☐ Ok ☐ Falhou | |
| 5.3 | (Só se a conta for gratuita) Toque em "Nova". | Aparece a mensagem "A correção de redação é um recurso Premium. A oferta do plano ainda não está disponível neste app." Isso é o esperado para conta gratuita. Anote qual é o plano da conta de teste. | ☐ Ok ☐ Falhou | |
| 5.4 | Toque em um tema. | Abre "Proposta de redação", com o texto da proposta e os textos de apoio. Há um botão para ouvir a proposta em voz alta. Se algum texto de apoio não puder ser mostrado, aparece "Há textos de apoio que não podem ser exibidos aqui." | ☐ Ok ☐ Falhou | |
| 5.5 | Toque em "Fotografar a redação". | Abre a tela "Foto da redação". Se você não tiver escolhido o tema, aparece "Escolha o tema antes de fotografar a redação.", com o botão "Escolher o tema". | ☐ Ok ☐ Falhou | |
| 5.6 | (Primeira vez) Na tela de foto, toque em "Agora não". | Você volta sem enviar nada. | ☐ Ok ☐ Falhou | |
| 5.7 | (Primeira vez) Toque de novo em "Fotografar a redação" e leia a tela "Antes de enviar". | Aparecem quatro blocos: "O que é enviado", "Para quem", "Para quê" e "Por quanto tempo". Há o aviso "Texto provisório: a versão final ainda será definida.", que é esperado. Anote se o texto ficou claro para você. | ☐ Ok ☐ Falhou | |
| 5.8 | Toque em "Autorizar e continuar". | A tela segue para a câmera ou para a lista de fotos da redação. | ☐ Ok ☐ Falhou | |
| 5.9 | Na primeira vez que o app usar a câmera, toque em "Permitir câmera" e aceite a permissão do aparelho. | Aparece o visor da câmera e o botão "Capturar foto". | ☐ Ok ☐ Falhou | |
| 5.10 | (Opcional, em outro teste) Negue a permissão da câmera. | Aparece "O acesso à câmera está desativado. Ative-o nos ajustes do aparelho para fotografar a folha.", com o botão "Abrir ajustes", que abre os ajustes do aparelho. | ☐ Ok ☐ Falhou | |
| 5.11 | Toque em "Capturar foto" com uma folha de redação inteira, em pé e com boa luz. | A foto aparece na tela, com "Tirar outra" e "Adicionar página". Você pode usar a lanterna pelo botão de luz; a tela diz "Lanterna ligada" ou "Lanterna desligada". | ☐ Ok ☐ Falhou | |
| 5.12 | Sem nenhuma foto, observe a tela de fotos. | Aparece "Nenhuma foto ainda", com "Tirar foto da redação". O botão "Enviar para correção" fica desativado, com a dica "Fotografe a folha para poder enviar." | ☐ Ok ☐ Falhou | |
| 5.13 | Com uma ou mais fotos, toque em "Enviar para correção". | O app abre a tela "Sua redação". Aparecem "Redação recebida com sucesso!" e a mensagem "Estamos corrigindo sua redação. Avisaremos quando terminar.". | ☐ Ok ☐ Falhou | |
| 5.14 | Na tela "Sua redação", quando aparecer a pergunta "Quer ser avisado quando a correção terminar?", toque em "Avisar-me" e aceite a permissão do aparelho. | A pergunta some. Ao fim da correção, o aviso chega ao aparelho. | ☐ Ok ☐ Falhou | |
| 5.15 | (Sem internet) Desligue a internet e envie uma redação. | Aparece "Guardada neste aparelho. Aguardando o envio." ou "Sem conexão no momento. Enviaremos assim que houver internet.". Ao ligar a internet de novo, o envio acontece sozinho. | ☐ Ok ☐ Falhou | |
| 5.16 | Espere a correção terminar (pode levar alguns minutos). | A tela mostra "Resultado", com as notas e as seções "Ponto forte" e "A melhorar". Anote se o resultado chegou e se o texto está legível. | ☐ Ok ☐ Falhou | |
| 5.17 | (Opcional) Envie uma foto ilegível, por exemplo, tampada ou muito escura. | Aparece "Não conseguimos ler a folha. Fotografe de novo, com boa luz.", com o botão "Fotografar de novo". Os botões "Descartar" e "Cancelar envio" também aparecem. | ☐ Ok ☐ Falhou | |
| 5.18 | (Opcional, só quando o limite do mês for atingido) Tente enviar outra redação. | Aparece "Você usou as N correções deste mês." e a data de renovação. | ☐ Ok ☐ Falhou | |
| 5.19 | Vá em Perfil, toque em "Uso de IA na redação" e depois em "Revogar autorização". Confirme em "Revogar". | Aparece "Autorização revogada." Depois, ao fotografar outra redação, o app pede a autorização de novo, na tela "Antes de enviar". | ☐ Ok ☐ Falhou | |

## 6. Perfil

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 6.1 | Abra a aba Perfil. | Aparecem o título "Configurações" e o bloco do plano. Se a conta for gratuita, aparece "Plano gratuito". Se for Premium, aparece "Plano Premium", com "Correções de redação neste mês: X de Y usadas". Depois, a lista: "Métodos de foco", "Vestibular principal", "Objetivo de nota", "Cronograma de estudo", "Lembretes e avisos" (seção 10), "Uso de IA na redação", "Excluir minha conta" e "Sair da conta". No grupo "AJUDA", aparece "Enviar feedback" (seção 12). Se a conta for gratuita, o bloco do plano também mostra "Ver planos" (seção 13). | ☐ Ok ☐ Falhou | |
| 6.2 | Toque em "Objetivo de nota", escolha a prova e a nota e toque em "Salvar objetivo". | Volta ao Perfil, e a linha "Objetivo de nota" mostra "N pontos". Se não salvar, aparece "Não foi possível salvar o objetivo. Tente de novo." | ☐ Ok ☐ Falhou | |
| 6.3 | Toque em "Cronograma de estudo" e depois em "Adicionar", na seção "Blocos de estudo". | Abre "Novo bloco", com os campos "O que estudar" (exemplo: "Ex.: Matemática · Funções"), "Horário", "Duração", "Dias" e "Vestibular". | ☐ Ok ☐ Falhou | |
| 6.4 | Toque em "Concluir bloco" sem preencher o nome. | Aparece "Dê um nome ao bloco.". Depois, sem escolher nenhum dia, aparece "Escolha pelo menos um dia.". | ☐ Ok ☐ Falhou | |
| 6.5 | Preencha o nome, o horário, a duração, os dias e o vestibular, toque em "Concluir bloco" e depois em "Salvar cronograma". | O bloco aparece na lista de "Blocos de estudo". Se o salvamento falhar, aparece "Não foi possível salvar o cronograma. Tente de novo.". | ☐ Ok ☐ Falhou | |
| 6.6 | Toque no bloco criado, depois em "Remover bloco" e confirme em "Salvar cronograma". | O bloco some da lista. | ☐ Ok ☐ Falhou | |
| 6.7 | Toque em "Uso de IA na redação". | Aparece "Autorizado em" com a data, ou "Não autorizado", conforme a sua escolha anterior. | ☐ Ok ☐ Falhou | |
| 6.8 | (Por último, só na conta de teste) Toque em "Excluir minha conta". | Abre a tela "Excluir conta", com a lista "O que você perde", a seção "Assinatura", a seção "O que fica por um tempo" e, no iPhone, "Acesso pela Apple". | ☐ Ok ☐ Falhou | |
| 6.9 | Na tela "Excluir conta", observe o botão "Excluir minha conta". | Ele fica desativado, com a dica "Confirme que entendeu para continuar.", até você ligar a opção "Entendi que não é possível desfazer". | ☐ Ok ☐ Falhou | |
| 6.10 | (Sem internet) Desligue a internet e observe o botão "Excluir minha conta". | A dica muda para "A exclusão precisa de conexão com a internet." | ☐ Ok ☐ Falhou | |
| 6.11 | Com a internet ligada, ligue a opção "Entendi que não é possível desfazer" e toque em "Excluir minha conta". | Aparece "Pedido de exclusão recebido", com "Fechar" e, no iPhone, "Ver instruções". Ao fechar, o app volta para a tela "Bem-vindo", com o aviso "A exclusão da sua conta foi aceita e você saiu dela neste aparelho.". | ☐ Ok ☐ Falhou | |

## 7. Foco

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 7.1 | No Início, toque em "Iniciar sessão de foco". | Abre "Métodos de estudo", com três opções: "Pomodoro" (25 min de foco e 5 de pausa), "Método 52/17" (52 min de foco e 17 de pausa) e "Flowtime" (sem tempo fixo). | ☐ Ok ☐ Falhou | |
| 7.2 | Toque em "Pomodoro". | Abre a tela do cronômetro, com a etiqueta "Foco", o tempo, o botão "Iniciar", "Reiniciar fase", "Pular para a próxima fase" e "Configurar tempos". | ☐ Ok ☐ Falhou | |
| 7.3 | Toque em "Iniciar" e depois em "Pausar". | O tempo começa a correr e depois para. O botão muda entre "Iniciar" e "Pausar". | ☐ Ok ☐ Falhou | |
| 7.4 | Toque em "Pular para a próxima fase". | A etiqueta muda para "Pausa curta". Depois de algumas sessões de foco, a pausa passa a ser "Pausa longa". | ☐ Ok ☐ Falhou | |
| 7.5 | Toque em "Configurar tempos". Use os botões de mais (+) e de menos (−) de cada campo: "Foco", "Pausa curta", "Pausa longa" e "Sessões até pausa longa". Depois toque em "Salvar". | Os valores não passam dos limites: Foco de 5 a 60 min, Pausa curta de 1 a 30 min, Pausa longa de 5 a 45 min e Sessões de 2 a 8. Ao salvar, o cronômetro usa os novos tempos. Se não salvar, aparece "Não foi possível salvar os tempos. Tente de novo.". | ☐ Ok ☐ Falhou | |
| 7.6 | Volte e toque em "Método 52/17". | Abre a tela com a descrição "Blocos mais longos de foco, com uma pausa mais generosa depois. Bom para quem entra no ritmo aos poucos." e o mesmo cronômetro do Pomodoro. | ☐ Ok ☐ Falhou | |
| 7.7 | Toque em "Flowtime". Depois toque em "Iniciar" e em "Terminar e descansar". | Antes de começar, aparece "Pronto para começar". Durante o foco, aparece "Foco em andamento". Depois de terminar, aparece "Pausa sugerida", com "Voltar ao foco". Abaixo, aparecem as estatísticas "foco hoje", "maior sessão" e "sessões". | ☐ Ok ☐ Falhou | |
| 7.8 | Em uma sessão de foco, toque no cartão "Estudando ... Trocar". | O app vai para a aba Estudo, para você trocar a matéria. | ☐ Ok ☐ Falhou | |

## 8. Modo offline e questões no aparelho

As questões ficam guardadas no aparelho e são atualizadas quando o app é aberto com internet, no máximo uma vez por hora. Sem internet, o app mostra o que já está guardado e esconde o que depende do servidor.

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 8.1 | (Com internet) Abra o app, entre na aba Estudo, toque em "Começar o treino" e responda algumas questões. | As questões aparecem com o enunciado e as alternativas, e a correção mostra "Resposta correta." ou "Resposta incorreta. A certa é a X.". | ☐ Ok ☐ Falhou | |
| 8.2 | (Sem internet) Desligue o Wi-Fi e os dados móveis. Feche o app por completo, abra de novo e entre na aba Estudo. | O app abre sem erro. Aparece a faixa "Sem conexão. Suas ações serão enviadas quando houver internet.", no topo das telas. | ☐ Ok ☐ Falhou | |
| 8.3 | (Sem internet) Toque em "Começar o treino" e responda as questões que aparecerem. | As questões guardadas aparecem e a correção mostra na hora. Se alguma questão estiver escondida, aparece "Algumas questões precisam de internet e estão escondidas.". | ☐ Ok ☐ Falhou | |
| 8.4 | (Sem internet) Em uma questão, observe o link "Abrir a prova oficial". | O link não aparece sem internet. | ☐ Ok ☐ Falhou | |
| 8.5 | (Sem internet) Responda todas as questões do filtro até acabar. | Aparece "Você já respondeu todas", com "Não sobrou questão nova neste filtro.". Se você pulou alguma, aparece o botão "Ver todas de novo". | ☐ Ok ☐ Falhou | |
| 8.6 | Ligue o Wi-Fi de novo e espere alguns segundos. Abra o treino outra vez. | O aviso "Algumas questões precisam de internet e estão escondidas." some e o link "Abrir a prova oficial" volta. | ☐ Ok ☐ Falhou | |

## 9. Desempenho e revisão de erros

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 9.1 | No Início, toque no cartão "Desempenho" ("Acertos, simulados, redações e tempo de foco"). | Abre a tela "Desempenho". Aparece o texto "Atualizado agora há pouco" ou "Atualizado há N min". | ☐ Ok ☐ Falhou | |
| 9.2 | Com a conta de teste sem nenhuma atividade, observe a tela "Desempenho". | Aparece "Você ainda não tem dados de desempenho", com a mensagem "Responda questões, faça um simulado ou estude com o cronômetro para ver o seu desempenho.". | ☐ Ok ☐ Falhou | |
| 9.3 | Responda 3 questões no treino da aba Estudo e volte ao "Desempenho". | A seção de questões mostra "N certas em M questões", com os números das suas respostas. Antes de responder, ela mostra "Você ainda não respondeu questões.". | ☐ Ok ☐ Falhou | |
| 9.4 | Observe as seções de simulados e de redações, sem nenhum concluído. | Aparecem "Nenhum simulado concluído." e "Nenhuma redação corrigida.". Na seção de redações, aparece também "Notas estimadas por correção de IA. Não substituem a nota oficial da prova.". | ☐ Ok ☐ Falhou | |
| 9.5 | Observe a seção "Tempo de foco". | Aparece o título "Tempo de foco" e o total "N nos últimos 30 dias". Se você concluir uma sessão de foco (seção 7), o total pode mudar. Anote se ele não muda. | ☐ Ok ☐ Falhou | |
| 9.6 | Com erros para revisar hoje, toque no botão "Revisar N erros de hoje" na tela "Desempenho". | Abre a tela "Questões para revisar". | ☐ Ok ☐ Falhou | |
| 9.7 | Na aba Estudo, observe o cartão "Revisão de erros". | O cartão aparece sempre. Mostra "Nada para revisar hoje" ou "N para revisar hoje". Ao tocar, abre a tela "Questões para revisar". | ☐ Ok ☐ Falhou | |
| 9.8 | Na tela "Questões para revisar", observe as abas de área e as questões. | Cada questão mostra a situação: "PENDENTE" ou "ERROU DE NOVO". Há o botão "Revisar agora", que abre o treino de revisão. | ☐ Ok ☐ Falhou | |
| 9.9 | Sem nada para revisar hoje, abra "Questões para revisar". | Aparece "Nada para revisar hoje", com "O que você errar volta aqui no dia de revisar.". Se houver questões para os próximos dias, aparece a linha "1 questão volta nos próximos dias." ou "2 questões voltam nos próximos dias.", conforme o número. | ☐ Ok ☐ Falhou | |
| 9.10 | (Sem internet) Desligue a internet e abra "Questões para revisar" e o "Desempenho". | Em "Questões para revisar", aparece "Algumas questões precisam de internet e estão escondidas.". Em "Desempenho", aparece "O desempenho precisa de internet. A revisão de erros funciona sem ela.", com o botão "Revisar erros". A revisão das questões guardadas continua funcionando. | ☐ Ok ☐ Falhou | |

## 10. Lembretes e avisos

Há duas chaves, ambas desligadas no início: "Lembrar dos blocos do cronograma" e "Avisar o fim das fases do cronômetro". A tela fica em Perfil, na linha "Lembretes e avisos", e também na tela "Cronograma de estudo". A permissão de notificações do aparelho só é pedida quando você liga uma chave.

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 10.1 | Vá em Perfil e toque em "Lembretes e avisos". | Abre a tela "Lembretes e avisos", com as duas chaves desligadas. Cada uma tem uma linha de ajuda: "Um aviso no horário de cada bloco, nos dias marcados." e "No Pomodoro, no 52/17 e na pausa do Flowtime, mesmo com o app em segundo plano.". | ☐ Ok ☐ Falhou | |
| 10.2 | Toque em "Lembrar dos blocos do cronograma" para ligar a chave. | Aparece o pedido de permissão de notificações do aparelho. Aceite e a chave fica ligada. | ☐ Ok ☐ Falhou | |
| 10.3 | (Opcional, em outro teste) Negue a permissão de notificações e tente ligar uma chave. | Aparece o aviso "Este aparelho não está permitindo as notificações do app. Sem a permissão, nenhum aviso aparece.", com os botões "Permitir notificações" e "Abrir os ajustes do aparelho". O segundo abre os ajustes do aparelho. | ☐ Ok ☐ Falhou | |
| 10.4 | Crie um bloco de estudo (passo 6.3) para daqui a 5 minutos, no dia de hoje. Com a chave de blocos ligada, feche o app e espere o horário. | No horário, aparece a notificação "Hora de estudar", com o nome do bloco. | ☐ Ok ☐ Falhou | |
| 10.5 | Vá em Configurar tempos (passo 7.5) e ajuste Foco para 5 min e Pausa curta para 1 min. Volte ao Pomodoro e ligue "Avisar o fim das fases do cronômetro" em "Lembretes e avisos". Inicie o cronômetro e deixe o app em segundo plano. | Quando o foco acabar, aparece a notificação "Hora da pausa", com "Seu tempo de foco terminou.". Quando a pausa acabar, aparece "Hora de voltar ao foco", com "A pausa terminou.". | ☐ Ok ☐ Falhou | |
| 10.6 | Desligue as duas chaves e espere o próximo horário de bloco. | Nenhum aviso chega. | ☐ Ok ☐ Falhou | |
| 10.7 | (Opcional, por último) Saia da conta (passo 1.3) e entre de novo. | Nenhum aviso de bloco chega depois de sair. | ☐ Ok ☐ Falhou | |

## 11. Fonte ampliada

Para este passo, aumente o tamanho da fonte do aparelho até o maior valor. O caminho muda conforme o aparelho: procure "Tamanho do texto" ou "Tamanho da fonte" nos ajustes. Depois abra o app. Com fonte grande, o texto cresce, e os blocos que ficavam lado a lado passam a ficar um embaixo do outro. Os nomes das abas e os números grandes crescem até um limite, para não se sobrepor.

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 11.1 | Abra a aba Início. | Os textos ficam maiores, sem serem cortados. Os cartões se ajustam à altura do texto. | ☐ Ok ☐ Falhou | |
| 11.2 | Observe os nomes das abas da barra de baixo. | Os nomes crescem até um limite e não são cortados nem se sobrepõem. | ☐ Ok ☐ Falhou | |
| 11.3 | Abra "Desempenho" (passo 9.1). | Os números ficam embaixo do nome de cada seção, e não ao lado. | ☐ Ok ☐ Falhou | |
| 11.4 | Abra "Questões para revisar" (passo 9.7). | A situação da questão, como "PENDENTE", fica embaixo do texto da questão. | ☐ Ok ☐ Falhou | |
| 11.5 | Abra o resultado de uma redação (passo 5.16). | O "Ponto forte" e o "A melhorar" ficam um embaixo do outro. | ☐ Ok ☐ Falhou | |
| 11.6 | Em Foco, abra "Configurar tempos" (passo 7.5). | O contador de cada campo fica embaixo da explicação, e os valores cabem na tela. | ☐ Ok ☐ Falhou | |
| 11.7 | Em uma sessão de foco (passo 7.2), observe o tempo e as estatísticas de "foco hoje", "maior sessão" e "sessões" (passo 7.7). | O tempo grande e os totais aparecem inteiros, sem cortes. | ☐ Ok ☐ Falhou | |
| 11.8 | Em um simulado em andamento (passo 4.6), observe o botão "Todas as questões". | O botão aparece inteiro, sem cortes. | ☐ Ok ☐ Falhou | |

Se algum texto ficar cortado, sobreposto ou fora da tela, anote o nome da tela e o passo. Essa é uma falha, mesmo que o texto apareça.

## 12. Feedback e relato de problemas

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 12.1 | Vá em Perfil, no grupo "AJUDA", e toque em "Enviar feedback". | Abre a tela "Enviar feedback", com o texto "Conte o que aconteceu ou o que poderia melhorar.", o campo "Detalhes (opcional)" e o botão "Enviar". | ☐ Ok ☐ Falhou | |
| 12.2 | Escreva um detalhe e toque em "Enviar". | Aparece "Recebemos o seu relato. Obrigado por ajudar.". Toque em "Concluir" para voltar. | ☐ Ok ☐ Falhou | |
| 12.3 | (Sem internet) Desligue a internet, escreva um detalhe e toque em "Enviar". | Aparece "Seu relato ficou guardado no aparelho e será enviado quando houver conexão.". Ao ligar a internet, o envio acontece sozinho. | ☐ Ok ☐ Falhou | |
| 12.4 | Em Estudo, abra o treino, responda uma questão e toque em "Relatar um problema". | Abre a tela "Relatar um problema", com "O que está errado?" e as opções "O gabarito está errado", "O texto tem erro", "Problema na imagem", "A matéria ou o assunto está errado" e "Outro problema". | ☐ Ok ☐ Falhou | |
| 12.5 | Escolha "Outro problema" e deixe o campo "Descreva o que aconteceu" vazio. | O botão "Enviar" fica desativado, com a dica "Descreva o que aconteceu.". | ☐ Ok ☐ Falhou | |
| 12.6 | Escreva o que aconteceu e toque em "Enviar". | Aparece "Recebemos o seu relato. Obrigado por ajudar.". | ☐ Ok ☐ Falhou | |
| 12.7 | Abra o resultado de um simulado (passo 4.10) e toque no ícone de bandeira ao lado de uma questão. | Abre a tela "Relatar um problema" para aquela questão, com as opções de motivo. | ☐ Ok ☐ Falhou | |

## 13. Planos e assinatura

A compra depende da loja e da chave de configuração do build. Por isso, este roteiro só confere a tela de planos. Se a loja não estiver configurada no build, os passos abaixo mostram isso, e é o resultado esperado.

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 13.1 | Com a conta gratuita e a internet ligada, vá em Perfil e observe o bloco do plano. | Aparece "Plano gratuito", com "A correção de redação por IA é um recurso Premium." e o botão "Ver planos". Se o build não tiver a chave da loja, aparece também "A assinatura ainda não está disponível neste app.". | ☐ Ok ☐ Falhou | |
| 13.2 | Toque em "Ver planos". | Abre a tela de planos, com os benefícios "Correção de redação por IA", com "5 correções por mês em temas do Enem. A nota por competência é uma estimativa, não a oficial da prova.", e "Evolução das notas", com "As notas das suas redações aparecem no Desempenho.". | ☐ Ok ☐ Falhou | |
| 13.3 | Observe os planos. | Aparecem "PLANO MENSAL" e "PLANO ANUAL", com o aviso de renovação automática até você cancelar. Enquanto a loja responde, aparece "Carregando os preços da loja…". Se a loja não responder, aparece "Não foi possível falar com a loja.". Anote qualquer preço que apareça antes de a loja responder. | ☐ Ok ☐ Falhou | |
| 13.4 | Observe o botão "Assinar agora" e o botão "Restaurar compras". | Sem a loja configurada, "Assinar agora" fica desativado. Se você tocar em "Restaurar compras" com uma conta sem assinatura, aparece "Não encontramos assinatura ativa nesta conta da loja. Se você assinou com outro login, Google ou Apple, entre com ele.". | ☐ Ok ☐ Falhou | |
| 13.5 | (Sem internet) Desligue a internet e abra "Ver planos". | Aparece "A assinatura precisa de internet.". | ☐ Ok ☐ Falhou | |
| 13.6 | Toque em "Fechar" (o X no topo). | Você volta para a tela anterior, sem comprar nada. | ☐ Ok ☐ Falhou | |

## Anexo para a equipe: onde fica cada tela

Este anexo é para a equipe, não para quem testa. Ele liga cada seção do roteiro ao código da ponta `docs/roteiroTestes`, para facilitar a correção de falhas.

| Seção | Rota (`src/app/`) | Tela (`src/features/`) |
| --- | --- | --- |
| 1. Entrada e conta | `login.tsx`, `(entrada)/onboarding.tsx` | `account/ui/LoginScreen.tsx`, `account/ui/OnboardingScreen.tsx` |
| 2. Início | `(tabs)/index.tsx` | `home/ui/HomeScreen.tsx` |
| 3. Estudo | `(tabs)/estudo.tsx`, `treino.tsx` | `questions/ui/StudyScreen.tsx`, `questions/ui/PracticeScreen.tsx` |
| 4. Simulados | `(tabs)/simulados.tsx`, `simulado/[paperId].tsx`, `simulado/andamento.tsx`, `simulado/resultado/[mockExamId].tsx` | `mock-exams/ui/MockExamsScreen.tsx`, `MockExamStartScreen.tsx`, `MockExamRunScreen.tsx`, `MockExamResultScreen.tsx` |
| 5. Redação | `(tabs)/redacao.tsx`, `redacao/nova.tsx`, `redacao/tema/[themeId].tsx`, `redacao/foto.tsx`, `redacao/[essayId].tsx` | `essay/ui/EssayListScreen.tsx`, `EssayThemeListScreen.tsx`, `EssayThemeScreen.tsx`, `EssayPhotoScreen.tsx` (com `PhotoCapture.tsx`, `EssayConsentScreen.tsx` e `AccessGate.tsx`), `EssayStatusScreen.tsx` (com `EssayResultView.tsx`, `PushPrompt.tsx`) |
| 6. Perfil | `(tabs)/perfil.tsx`, `(conta)/uso-de-ia.tsx`, `(conta)/excluir-conta.tsx`, `(planejamento)/cronograma.tsx`, `(planejamento)/objetivo-nota.tsx` | `account/ui/AccountScreen.tsx`, `AiConsentScreen.tsx`, `DeleteAccountScreen.tsx`, `routine/ui/ScheduleScreen.tsx`, `performance/ui/ScoreGoalScreen.tsx` |
| 7. Foco | `(foco)/metodos-estudo.tsx`, `(foco)/pomodoro.tsx`, `(foco)/pomodoro-config.tsx`, `(foco)/metodo-5217.tsx`, `(foco)/flowtime.tsx` | `routine/ui/FocusMethodsScreen.tsx`, `PomodoroScreen.tsx`, `PomodoroConfigScreen.tsx`, `LongBlocksScreen.tsx`, `FlowtimeScreen.tsx` (com `FocusTimer.tsx` e `FocusStats.tsx`) |
| 8. Modo offline | `(tabs)/estudo.tsx`, `treino.tsx`, `simulado/[paperId].tsx` | `questions/ui/StudyScreen.tsx`, `PracticeScreen.tsx`, `mock-exams/ui/MockExamStartScreen.tsx`, `components/OfflineBanner.tsx` (faixa global, em `components/Screen.tsx`), `core/content/sync.ts` (sincronia do acervo, no máximo uma vez por hora) |
| 9. Desempenho e revisão | `(planejamento)/desempenho.tsx`, `(questoes)/fila-revisao.tsx`, cartão em `(tabs)/index.tsx` | `performance/ui/PerformanceScreen.tsx`, `questions/ui/ReviewQueueScreen.tsx`, cartão "Revisão de erros" em `StudyScreen.tsx`, cartão "Desempenho" em `home/ui/HomeScreen.tsx` |
| 10. Lembretes e avisos | `(conta)/avisos.tsx`, linha em `(tabs)/perfil.tsx` e `(planejamento)/cronograma.tsx` | `account/ui/NotificationSettingsScreen.tsx`, `core/reminders/study-reminders.ts` (blocos), `core/reminders/timer-alert.ts` e `use-timer-alert.ts` (fases do cronômetro), `features/routine/events/ReminderSync.tsx` (montado em `app/_layout.tsx`) |
| 11. Fonte ampliada | (todas) | `hooks/use-large-text.ts` (limite de 1,3), usado em `FocusStats.tsx`, `PomodoroConfigScreen.tsx`, `EssayResultView.tsx`, `MockExamRunScreen.tsx`, `ReviewQueueScreen.tsx` e `PerformanceScreen.tsx` |
| 12. Feedback e relato | `relatar.tsx`, `(tabs)/perfil.tsx` (grupo "AJUDA") | `feedback/ui/FeedbackScreen.tsx`, `ReasonList.tsx`, `components/ReportProblemButton.tsx`, `constants/feedback.ts` (em `feat/assinaturaPremium`) |
| 13. Planos | `(gamificacao)/paywall.tsx`, bloco do plano em `(tabs)/perfil.tsx` | `account/ui/PaywallScreen.tsx`, `PlanCard.tsx`, `core/billing/store-config.ts` (em `feat/assinaturaPremium`) |

Telas que só existem no build de desenvolvimento, fora do roteiro (lista em `src/constants/routes.ts`, `DEV_ONLY_ROUTES`): `(questoes)/revisao-conteudo`, `(redacoes)/redacao-resultado`, `(gamificacao)/conquistas`, `(gamificacao)/compartilhar`, `(assistente)/assistente-texto` e `(assistente)/assistente-voz`. A `(questoes)/fila-revisao` já não é exclusiva do desenvolvimento.

Nas telas de Início, Estudo, Perfil, Foco, Cronograma e Objetivo de nota, a prop `preview` é `__DEV__`. No build de teste ela é falsa, então essas telas mostram só dados reais ou o estado vazio.

As seções 12 e 13 vêm de `feat/assinaturaPremium` (ba41227), que ainda não está na `development`. Os passos delas precisam ser conferidos de novo quando essa branch entrar.

**Ainda não incluído nesta versão** (aguarda a branch do Front-End): sequência de dias. Também falta a conferência com TalkBack e VoiceOver em aparelho real (`docs/DESIGN.md`, pendente, e guia Front-End §11.4), que não entra no roteiro de quem testa.
