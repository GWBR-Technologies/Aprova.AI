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
