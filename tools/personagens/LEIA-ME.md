# Personagens prontos

Aba "Personagens" na Central de equipamento: nove personagens vestidos, 35 NC cada, comprados uma vez com o saldo da carteira. O personagem em uso aparece no lugar do operador na tela inicial, nas arenas, nos resultados, no Club e na City, para todos. Muda só a aparência: altura, vida, velocidade e área de acerto são as dos operadores.

## Colocar no ar (nesta ordem)

1. Publicar a página. Sem o banco, a aba não aparece.
2. Aplicar `supabase/migrations/20270110000000_nh_personagens.sql` no banco. Nasce tudo desligado.
3. No painel do SQL: `update persona_config set catalog_on = true, buy_on = true;` (ou `select adm_persona_config(true, true)` com a conta de admin).
4. Depois das primeiras vendas, conferir: `select * from persona_audit();` deve vir vazio.

## Preço e venda

- Mudar o preço: `select adm_persona_set('leo', 4000, true);` (centavos de NC). Quem já comprou não paga de novo.
- Tirar um da venda: `select adm_persona_set('leo', 3500, false);`. Quem comprou continua usando.
- Fechar só a venda: `select adm_persona_config(true, false);`. Esconder tudo: `select adm_persona_config(false, false);` ou apagar `personagens` em `config.js`.
- Com dinheiro de verdade, comprar exige a verificação de 18 anos, como na NH Store.
- Desfazer: `desfazer_nh_personagens.sql`. Recusa depois da primeira venda.

## Incluir outro personagem

1. Reduzir o modelo para cerca de 40 mil triângulos e colocar esqueleto no Meshy (5 créditos mais 1 para a redução).
2. Acrescentar em `lista.json` e rodar `montar.mjs` e `retratos.cjs`.
3. Acrescentar o nome em `personagens.js` e `i18n.js`, a altura deitado em `prone-ground.js` e a linha no banco (uma migração nova).

## Conferir

- `node tests/personagens.test.cjs`
- Banco: `sh tools/loja/testes/banco.sh 5493 /tmp/nhpersona` e `node --test tools/personagens/testes/conta.test.mjs` (pede um banco novo a cada vez)
- Tela: `node tools/personagens/conferir.cjs PASTA_DO_THREE PASTA_DAS_FOTOS`
