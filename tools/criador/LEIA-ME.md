# Lojas dos jogadores

O jogador manda uma imagem, ela vira roupa 3D com tecido que se mexe nos dois corpos, e quem tem loja pode vender. Tudo nasce **desligado** e nada disto está no site oficial.

## Regras (decididas em 02/01/2027)

| O quê | Quem paga | Quem recebe |
|---|---|---|
| Abrir loja, 50 NC, com 3 peças incluídas | jogador | NeewHonor |
| Criar uma peça (preço em `gen_cents`) | jogador | NeewHonor |
| Vender uma peça de custo 2 por 5 | comprador | criador 3, NeewHonor 2, em cada cópia |

Comissões, cumulativas, cada uma na sua linha do extrato:

| Linha | Quando | Para quem |
|---|---|---|
| `buy10` | 10% da abertura da loja e de cada criação paga | quem indicou o jogador |
| `creator_sale` | 10% da parte da NeewHonor na venda (0,20 no exemplo) | quem indicou o criador |
| `spend` | 1 NC a cada 50 NC completos de gasto; o resto acumula | quem indicou quem gastou |
| `nh_store` | 10% da roupa oficial (já existia) | quem indicou o comprador |

Abrir loja rende 5 + 1 = 6 NC. Estorno refaz a conta. A mesma modalidade não paga duas vezes pela mesma compra.

Leituras nossas, a confirmar com o dono do projeto: entrada de partida não conta como gasto (`spend_matches`); as comissões de depósito do Indique e Ganhe continuam como estão; peça incluída na loja não gera comissão ao ser criada, e na venda a parte da NeewHonor dela é o preço de criação do dia em que foi feita; toda peça passa por aprovação antes de entrar à venda.

## Onde está cada coisa

- `supabase/migrations/20270104000000_nh_criador.sql`: tabelas, regras, permissões e depósitos privados. Desfazer: `desfazer_nh_criador.sql`.
- Para a tela do Indique e Ganhe: cada linha de `aff_statement` traz `order`, um código embaralhado igual para as comissões da mesma compra (vazio quando não dá para saber), e `aff_home` traz `policy.store` (`fee_bps`, `block`, `reward`) enquanto as comissões das lojas estão ligadas.
- `servidor/`: fila, provedor de teste, provedor Meshy e `vestir.mjs`, que ajusta a roupa aos corpos, prende nos ossos e prepara o tecido.
- `moldes/`: moldes do provedor de teste, feitos por `moldes.mjs` a partir de peças da NH Store.
- `loja/criador.js` (ateliê), `loja/arquivos.js` (arquivos privados), `admin/criador.js` (equipe), `club/club.js` e `club/people.js` (roupa no Club e compra no toque).
- `previa/`: a página de prévia, com o banco de verdade rodando dentro do navegador.

## Chaves

- Página: `criador: true` em `config.js`, junto de `loja: true`. Sem a linha, nada aparece e o Club continua como era.
- Banco: painel > NH Store > Lojas dos jogadores (ateliê, vendas, comissões, preços e limites).
- Meshy: só com `CRIADOR_MESHY=sim` e `MESHY_API_KEY` nos segredos do servidor, e `provider` em `meshy`.

## Meshy

O Meshy é chamado **uma vez por peça**, na criação. O modelo pronto fica em `criador-pecas` e todas as vendas usam esse arquivo; vender não cria pedido. Se a resposta do Meshy se perder, a fila procura a tarefa; se não achar, devolve o valor à pessoa e não pede outra. Só pede de novo quando o Meshy recusou o pedido sem criar nada. Preço: 2 NC por criação (`gen_cents`), decidido pelo dono em 02/01/2027.

Custo medido em 02/01/2027: **20 créditos por peça** (`meshy-smart-topology-latest` com textura `meshy-n1`). Seis peças de teste, 120 dos 200 créditos autorizados. As seis passaram no encaixe nos dois corpos.

Ainda não testado: a chamada pela API direta. As seis peças vieram pelo conector, então os nomes dos campos em `provedorMeshy` precisam ser conferidos com a documentação na primeira chamada.

Funciona: camiseta, moletom, jaqueta, calça, bermuda e saia. Regata ainda sem teste com peça gerada. Não funciona: vestido, macacão, calçado e acessório. Foto com mangas ou pernas coladas é recusada e o valor volta. De uma foto só de frente, as costas são inventadas pelo Meshy.

O modo de teste **não gera** roupa: pinta a imagem num molde nosso do tipo escolhido.

## Testes

```
sh tools/loja/testes/banco.sh 5493 /tmp/nhcriadorpg
PORTA=5493 node --test tools/criador/testes/dinheiro.test.mjs
PORTA=5493 node --test tools/criador/testes/fila.test.mjs     # GERADA=<peça do Meshy>.glb testa também o encaixe de verdade
```

## Montar a prévia

```
node tools/loja/previa/banco.mjs /tmp/loja.tar.gz
node tools/criador/previa/banco.mjs /tmp/loja.tar.gz /tmp/banco.tar.gz /tmp/pecas
node tools/criador/previa/publicar.mjs /tmp/site /tmp/banco.tar.gz /tmp/pecas <pasta club-server>
```

Precisa de `@electric-sql/pglite`, `sharp` e `three@0.170.0` (`MODULOS=<pasta>/x.js` aponta para onde estão). As regras do servidor do Club ficam fora do GitHub.

## Para publicar, quando for aprovado

Decidido pelo dono em 02/01/2027: NH Store e lojas no site oficial, com NC de verdade e exigência de 18 anos; City e Avatar escondidos.

1. Cópia do banco. Ensaio de cada arquivo com `rollback` no lugar do `commit`, depois a instalação, nesta ordem: `20270101220000_nh_store`, `20270102000000_nh_avatar` (fica desligado; as lojas usam a função da prova de idade), `20270104000000_nh_criador`. City e consumo do Club ficam de fora. Tudo nasce desligado.
2. Página (`loja` e `criador` em `config.js`, `city` falso, sem `avatar`) e cache novo no `sw.js`.
3. Ligar a loja e as vendas, conferir `aff_audit()`, `store_audit()` e `criador_confere()` vazios.
4. Programa da fila no servidor. Ele não usa a chave mestra do banco: instale `20270105000000_nh_criador_fila.sql`, crie a conta técnica com `servidor/conta.sql` (só o hash da senha) e guarde `FILA_EMAIL`, `FILA_SENHA`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CRIADOR_MESHY=sim` e `MESHY_API_KEY` num arquivo com permissão 600 fora do repositório. Essa conta só alcança a fila das roupas e os dois depósitos de arquivos.
5. Uma criação de verdade com `servidor/ensaio.mjs` (20 créditos). Só depois ligar o ateliê (`on_`), com teto baixo em `total_day`.

Para desfazer o banco, rode `desfazer_nh_criador_fila.sql` antes de `desfazer_nh_criador.sql`.
