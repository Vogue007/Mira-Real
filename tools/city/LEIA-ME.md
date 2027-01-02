# Abrir a City no site oficial
Só com o ok do dono. Tudo nasce desligado; cada passo pode ser desfeito sozinho.
1. Página: `city: true` em `config.js`, nova versão do cache em `sw.js`, PR para o main.
2. Banco oficial, nesta ordem: `20270106000000_nh_city.sql` e `20270106010000_nh_club_consumo.sql`. Com dinheiro de verdade, comprar exige a verificação de 18 anos.
3. Abrir os estúdios: `update city_config set catalog_on = true, buy_on = true`. Só ver e provar: `buy_on = false`.
4. Bar e DJ do Club: pacote `club-oficial-v2` nos arquivos do projeto, com o passo a passo dentro.
5. Depois das primeiras compras: `select * from city_audit()` e `select * from store_audit()` vazios.

Testar antes de abrir para todos: com `city: false`, o endereço `https://neewhonor.com/?city=1` mostra o botão só naquela aba. As compras já são de verdade.

Fechar: `update city_config set catalog_on = false, buy_on = false` (o que foi comprado continua guardado) e `city: false` no `config.js`. Os arquivos `tools/estilo/desfazer_nh_city.sql` e `tools/club/desfazer_nh_club_consumo.sql` só funcionam antes da primeira venda.

Preços: `update city_items set price_cents = 200 where code = 'corte_liso'` e `update club_nx_menu set price = 10 where code = 'dj_orla'`. Se mudar os do Club, mudar também `club/cardapio.js`.

Regra que já vale: gastos na City contam para quem indicou (1 NC a cada 50 NC gastos), pela conta das lojas dos jogadores.

Testes: `sh tools/loja/testes/banco.sh 5488`, depois `node --test tools/estilo/testes/conta.test.mjs tools/club/testes/consumo.test.mjs`.
