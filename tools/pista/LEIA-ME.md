# Pista da Baía
Um carro, uma volta cronometrada e ranking de tempos. Sem outros jogadores, sem venda e sem prêmio. Nasce escondida (`pista: false` em `config.js`).
- `pista/tracado.js` traçado, `carro.js` direção, `cenario.js` cenário, `modelo.js` carro e rodas, `som.js`, `ranking.js` tempos e medalhas, `pista.js` telas e controles.
- Testar no site: `https://neewhonor.com/?pista=1`, depois Explorar cidade e a porta do NH Motors. Aparece só naquela aba.
- Abrir para todos: `pista: true` em `config.js` e nova versão em `sw.js`.
- Ranking entre jogadores: aplicar `20270107000000_nh_pista.sql` e rodar `update pista_config set ligada = true`. Antes disso os tempos ficam só no aparelho. O banco recusa tempos que não cabem no relógio dele, mas o tempo é medido no aparelho: não usar para prêmio.
- Mudou o traçado ou a direção? Aumente `VERSAO` em `tracado.js` e `versao` em `pista_config`, para não misturar tempos.
- Página avulsa: `python3 tools/pista/publicar.py <saída> <pacote three 0.170.0>`.
- Testes: `node --test tools/pista/testes/volta.test.mjs` e, com o banco de `tools/loja/testes/banco.sh`, `node --test tools/pista/testes/ranking.test.mjs`.
