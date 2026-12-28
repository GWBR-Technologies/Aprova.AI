# Roteiro de teste em aparelho

Este roteiro ensina como testar o Aprova.AI em um iPhone e em um Android, sem precisar saber programar. Siga os passos na ordem. Em cada passo, compare o que aconteceu com o **resultado esperado** e marque **Ok** ou **Falhou**. Se algo falhar, escreva na coluna **Anotação** o que você viu, em poucas palavras. Se puder, tire uma foto da tela.

As mensagens entre aspas são o texto exato que o app mostra. Se o texto for diferente, anote isso também.

## Antes de começar

- **Versão do app:** instale o build de teste (preview) enviado pela equipe. Não use o build de desenvolvimento: ele mostra telas com dados de exemplo, que não são reais.
- **Aparelhos:** um iPhone e um Android. O botão "Continuar com Apple" só aparece no iPhone.
- **Conta:** use uma conta de teste, entrando com Google (e com Apple, no iPhone). Não use a sua conta pessoal de estudo. O último passo do roteiro exclui essa conta.
- **Internet:** comece com Wi-Fi. Os passos marcados como "sem internet" pedem para desligar o Wi-Fi e os dados móveis, e depois ligar de novo.
- **Permissões:** o app pede acesso à câmera, para fotografar a redação, e pode pedir permissão para avisos. Aceite quando o passo pedir e recuse quando o passo pedir para recusar.
- **Servidor:** as telas que buscam dados precisam do servidor de teste. Se ele estiver fora do ar, o app mostra uma mensagem de erro. Isso é um resultado a anotar, não um erro do seu teste.
- **Fora deste roteiro:** assistente de texto e de voz, conquistas, compartilhar, paywall, revisão de erros e revisão de conteúdo. Essas telas só existem no build de desenvolvimento e ainda não têm dados reais. A assinatura do Premium também não está disponível neste app, então não há compra para testar.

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
| 2.1 | Abra a aba Início, no centro da barra de baixo. | Aparece uma saudação que muda conforme a hora: "Bom dia", "Boa tarde" ou "Boa noite". Há o cartão "Iniciar sessão de foco" (Pomodoro, 52/17 ou Flowtime), o cartão "Redação" e o aviso "Sem dados de estudo". O aviso aparece sempre neste build, é esperado. | ☐ Ok ☐ Falhou | |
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
| 3.6 | Toque em "Próxima questão" e continue até o fim das questões do filtro. | Aparece "Fim das questões", com o texto "Você viu todas as questões publicadas para este filtro." Se o filtro não tiver questões, aparece "Nenhuma questão publicada". | ☐ Ok ☐ Falhou | |
| 3.7 | Volte a Estudo e toque em um tema da seção "Por tema". | Abre o treino só com as questões daquele tema. | ☐ Ok ☐ Falhou | |
| 3.8 | (Sem internet) Desligue a internet e abra a aba Estudo. Depois toque em "Começar o treino". | Aparece "Sem conexão. Os temas aparecem quando a internet voltar." em "Por tema". Ao começar o treino, aparece "Sem conexão. As questões carregam quando a internet voltar." | ☐ Ok ☐ Falhou | |
| 3.9 | (Com a internet ligada de novo) Responda uma questão, desligue a internet e responda a próxima. | A correção aparece na hora e nenhuma mensagem de erro aparece. Quando a internet voltar, a resposta é enviada sozinha. Se aparecer "Não foi possível guardar esta resposta no seu histórico.", anote. | ☐ Ok ☐ Falhou | |

## 4. Simulados

| Nº | Passo | Resultado esperado | Ok ou falhou | Anotação |
| --- | --- | --- | --- | --- |
| 4.1 | Abra a aba Simulados. | Aparecem o título "Simulados", a seção "Provas" e a seção "Seus resultados". Se não houver provas, aparece "Ainda não há provas publicadas neste vestibular." | ☐ Ok ☐ Falhou | |
| 4.2 | Toque em "Fazer este simulado" em uma prova. | Abre a tela da prova. Se houver mais de uma língua estrangeira, aparece a seção "Língua estrangeira". O botão "Começar o simulado" fica desativado com a dica "Escolha a língua estrangeira." até você escolher uma. | ☐ Ok ☐ Falhou | |
| 4.3 | Escolha a língua, se a prova pedir, e toque em "Começar o simulado". | Se a prova tiver imagens, aparece "Baixando imagens: X de Y". Depois abre a primeira questão e o cronômetro começa. | ☐ Ok ☐ Falhou | |
| 4.4 | (Sem internet) Desligue a internet e toque em "Fazer este simulado" em outra prova. | Aparece "Sem conexão. Para começar, a prova precisa ser baixada com internet." | ☐ Ok ☐ Falhou | |
| 4.5 | Na prova, responda algumas questões e use "Próxima" e "Anterior". Toque em "Todas as questões". | A barra "Questões respondidas" anda conforme você responde. A lista mostra cada questão como respondida ou em branco. | ☐ Ok ☐ Falhou | |
| 4.6 | Toque na seta de voltar e depois na aba Simulados. | Aparece a faixa "EM ANDAMENTO" com o botão "Continuar o simulado". Ao tocar nele, as respostas que você marcou continuam lá. | ☐ Ok ☐ Falhou | |
| 4.7 | Com um simulado em andamento, toque em "Fazer este simulado" em outra prova. | Aparece "Você já tem um simulado em andamento", com "Continuar o simulado" e "Descartar e escolher outro". | ☐ Ok ☐ Falhou | |
| 4.8 | Toque em "Descartar e escolher outro". Na pergunta "Descartar o simulado em andamento?", escolha "Manter". | Nada muda: o simulado em andamento continua salvo. | ☐ Ok ☐ Falhou | |
| 4.9 | Com questões em branco, toque em "Finalizar o simulado". | Aparece "Finalizar o simulado?", com o número de questões em branco e o aviso "Depois de finalizar, não dá para voltar." Escolha "Continuar a prova" para voltar sem finalizar. | ☐ Ok ☐ Falhou | |
| 4.10 | Toque em "Finalizar o simulado" de novo e confirme com "Finalizar". | Aparece "Corrigindo suas respostas. Você pode sair desta tela e voltar depois." Depois aparece o resultado, com o nome da prova, "Por área" e "Erradas e em branco". Se houver questões anuladas, aparece "Questões anuladas". | ☐ Ok ☐ Falhou | |
| 4.11 | (Sem internet) Finalize um simulado com a internet desligada. | Aparece "Simulado guardado no aparelho. Ele é enviado e corrigido quando houver conexão." Com a internet de volta, o resultado aparece em "Seus resultados". | ☐ Ok ☐ Falhou | |
| 4.12 | Toque em "Voltar aos simulados" na tela de resultado. Depois toque em um item de "Seus resultados". | Volta para a aba Simulados. O item abre o resultado daquele simulado. | ☐ Ok ☐ Falhou | |
| 4.13 | (Opcional, pode levar muito tempo) Deixe uma prova com tempo acabar. | Aparece "O tempo da prova acabou. Você ainda pode terminar e finalizar." A prova continua aberta até você finalizar. | ☐ Ok ☐ Falhou | |
