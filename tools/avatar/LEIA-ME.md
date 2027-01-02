# NH Avatar Studio

Módulo separado do jogo. O dono autorizou publicar no site oficial em 02/01/2027, com o Meshy ligado e 25 NC de verdade. Na prévia, o Meshy continua desligado.

## Abrir no computador

1. Instale o Node.js 22 ou mais novo.
2. No Windows, abra `ABRIR-NO-WINDOWS.bat`. Nos outros: `npm install` e `npm start`.
3. Abra http://localhost:8090/previa e entre com `lara@teste.nh`, código `123456`.

Para recomeçar, apague a pasta `dados`. A foto enviada na prévia fica só no computador, é apagada quando o modelo fica pronto, e o resultado é um modelo de exemplo, porque o Meshy está desligado.

## Como funciona

São 25 NC por personagem, com até 4 tentativas, 2 a cada 24 horas, até a pessoa aprovar uma. A tela mostra quantas restam. Aprovar encerra as tentativas: só o aprovado fica em Meus personagens e os outros são apagados. Para criar outro, paga de novo. Não há limite de personagens.

O que conta como tentativa:

| Situação | Conta? | Dinheiro |
|---|---|---|
| A criação ficou pronta | Sim | os 25 NC viram cobrança na primeira |
| A pessoa cancelou depois de a criação começar | Sim | igual |
| A pessoa cancelou ainda na fila | Não | continua reservado |
| Erro do serviço, foto recusada, modelo ruim, prazo | Não | continua reservado |
| Desistiu sem usar nenhuma, ou ficou 72 horas sem usar nenhuma | | os 25 NC voltam inteiros |

Depois de 6 erros em 24 horas, a conta espera até o dia seguinte, sem perder tentativas. As criações prontas não vencem: ficam guardadas até a pessoa escolher, desistir ou pagar outro pacote.

O programa `servidor/` pega o pedido da fila, pede o modelo, pede o esqueleto, converte para o corpo do jogo e testa os movimentos.

O modelo vira duas versões: **Meu rosto no corpo NeewHonor** (aceita as roupas da NH Store) e **Corpo inteiro da foto** (fica com a roupa da foto). Cada uma tem um arquivo leve para ver de longe.

## Situação

| Parte | Situação | Evidência |
|---|---|---|
| Reserva, cobrança única, devolução, prazos, limites, dois cliques | Testado | `testes/avatar.test.mjs`, PostgreSQL de verdade |
| Telas: pedido, fechar e voltar, cancelar, recusar, aceitar, trocar, excluir | Testado | Chromium, celular em pé e deitado, e computador |
| Queda de internet e falha do serviço | Testado | Chromium com a rede cortada e falhas simuladas |
| Idade 18+, consentimento, foto apagada, outra conta não vê | Testado | banco e Chromium, com imagem sintética |
| Andar, correr, sentar, dançar, acenar, jaqueta, bebida, guitarra | Testado | imagens reais da cena |
| Conversão do arquivo do Meshy | Testado | 14 pessoas da biblioteca da Microsoft e 1 arquivo Meshy que já era do projeto |
| Remover tudo do banco (`desfazer_nh_avatar.sql`) | Testado | instala, recusa com reserva aberta, remove, instala de novo |
| Criação do modelo a partir da imagem | Testado pelo conector | uma foto real autorizada, com `meshy-7.5` e `meshy-7`: 35 créditos, cerca de 2 minutos. Na prévia, o provedor local devolve um dos quatro modelos prontos, sem olhar a foto |
| Contrato com a API v2 do Meshy | Somente simulado | respostas falsas, conforme a documentação de 01/01/2027 |
| Semelhança com uma foto | Testado com uma pessoa | o `meshy-t2.5` não serviu (rosto diferente); o `meshy-7.5` ficou parecido. Não promete o mesmo para qualquer foto |
| Encaixe do arquivo do Meshy no corpo do jogo | Testado com a foto real | altura pelo queixo, sola plana, gola alta removida do pescoço e textura com margem (`servidor/embala.mjs`) |
| FPS em celular | Pendente | nenhum aparelho real foi usado |
| Avatar aparecendo na City e no Club | Pendente | `embed.js`, `meu.js` e `corpo.js` estão prontos para a City ligar |
| Dedos fechados na guitarra | Pendente | o esqueleto de 22 ossos do jogo não tem dedos |
| Pedido pela API direta, com `texture_resolution: 4k` | Pendente | confirma na primeira criação no site |
| Conta limitada da fila | Testado | só alcança `avatar_fila` e os dois depósitos |

## Ligar no site oficial

Pontos de privacidade e custo:

- **Uso para treinamento**: a política do Meshy não diz se usa as imagens para treinar. Diz que pode usar uma parte das imagens e dos resultados para avaliar qualidade (item 3.5) e não mostra como recusar. Peça uma resposta por escrito em support@meshy.ai.
- **Retenção**: pela API, os arquivos ficam 3 dias no Meshy. O estúdio manda apagar cada tarefa assim que o pedido termina.
- **Exclusão**: a foto sai do nosso depósito no fim do pedido. Quem quiser apagar dados no Meshy pede pelo mesmo e-mail, com resposta em até 30 dias.
- **Consentimento**: inclua o envio da foto ao Meshy na política de privacidade e nos termos do site. Os termos de uso do Meshy não puderam ser lidos daqui.
- **Preço e limites**: 25 NC, 4 tentativas e 2 por dia já vêm no banco. Cada criação gasta 35 créditos do Meshy (20 malha, 10 textura, 5 ossos), então um pacote pode custar até 140. `total_day` limita o gasto do dia somando todo mundo (20).

Depois:

1. Com cópia do banco antes, aplique nesta ordem: `20270107000000_nh_avatar_tentativas.sql` (recusa se já houver pedidos no formato antigo) e `20270109000000_nh_avatar_fila.sql`. As duas nascem desligadas.
2. Crie a conta técnica `fila-avatar@servidor.invalid` com `servidor/conta.sql` (só o hash da senha).
3. No servidor, construa a imagem com `servidor/Dockerfile` e rode com `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `AVATAR_FILA_EMAIL`, `AVATAR_FILA_SENHA`, `AVATAR_MESHY=sim` e `MESHY_API_KEY` num arquivo com permissão 600 fora do repositório. A chave nunca vai para o chat, o repositório, a página ou os registros. A chave mestra do banco não é usada.
4. Com uma conta da equipe: `adm_avatar_config('{"provider":"meshy","photo_on":true,"on":true}')`.
5. No `config.js`, `avatar: 'teste'` deixa `/avatar/` funcionando sem botão na tela inicial (o botão aparece com `?avatar=1`). Depois da primeira criação de verdade, troque por `avatar: true`.

## Desligar

- Parar novos pedidos: `adm_avatar_config('{"on":false}')`. Os pedidos abertos terminam.
- Parar só as fotos: `adm_avatar_config('{"photo_on":false}')`.
- Esconder: tire `avatar` do `config.js`.
- Cortar o Meshy: tire `AVATAR_MESHY` do servidor e reinicie.
- Remover: pare o programa, rode `desfazer_nh_avatar_fila.sql` e depois `desfazer_nh_avatar.sql`, que recusa se houver reserva aberta ou avatar entregue.

## Arquivos

- `avatar/`: telas, cena 3D, acessórios, `corpo.js` (veste o avatar), `meu.js` (baixa o avatar em uso), `embed.js` (porta da City).
- `supabase/migrations/20270102000000_nh_avatar.sql`: regras, dinheiro, depósitos privados.
- `tools/avatar/servidor/`: fila, provedores e conversão. `tools/avatar/previa/`: prévia local. `tools/avatar/publicar.mjs`: página avulsa.
- Testes: `tests/avatar.test.cjs` e `tools/avatar/testes/avatar.test.mjs`.

Modelos de exemplo: Microsoft Rocketbox, licença MIT. Estúdio, guitarra, copo e paisagem: feitos por código. Ver `CREDITS.md`.
