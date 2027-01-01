# NH Store (NH Fashion Factory)

Módulo separado da City e do Club. Está **desligado**: só aparece onde `config.js` tiver `loja: true`, e o banco só vende depois de `adm_store_config`.

## Ver funcionando
Siga `previa/LEIA-ME.md`. Direto do repositório: `MODULOS=<pasta>/x.js node previa/banco.mjs previa/banco.tar.gz` e depois `SITE=<raiz do repositório> MODULOS=<pasta>/x.js node previa/servidor.mjs` (`<pasta>` é onde você rodou `npm install` com o `previa/package.json`).

## Testes
- Banco: `sh testes/banco.sh 5491 /tmp/nhlojapg && PORTA=5491 node --test testes/loja.test.mjs` (precisa do PostgreSQL 16).
- Navegador, com a prévia recém-iniciada em 8080: `U=http://localhost:8080 node testes/navegador-demonstracao.mjs` e, com banco novo, `node testes/navegador-casos.mjs` (precisa do Playwright).

## Ligar e desligar
1. Banco: `supabase/migrations/20270101210000_nh_store.sql`. Nasce com loja, compra e comissão desligadas.
2. Publique a página antes do banco: uma página antiga em cache não conhece a linha "NH Store" do extrato.
3. Desligar só a comissão, as compras ou a loja: painel, aba NH Store. Esconder tudo da página: apague `loja` do `config.js`.
4. Remover do banco: `desfazer_nh_store.sql`. Ele só serve antes da primeira venda de verdade; depois, desligue pelo painel para não perder pedidos.
5. Ao publicar, suba a versão do cache em `sw.js`.

## Roupas
`corpos.py` faz os dois corpos, `roupas.py` as peças (corte, pano simulado no Blender, pintura), `medir.py` mede o caimento em movimento, `leve.mjs` compacta, `miniaturas.mjs` fotografa e `lote.mjs` monta o lote do painel. `garmentcode.py` traz moldes do GarmentCodeData, um por vez.
Limites para aprovar: até 12.000 triângulos e 900 KB por corpo; até 2% de pele aparecendo fora do lugar e até 6% da calça passando pela blusa em cada movimento.
