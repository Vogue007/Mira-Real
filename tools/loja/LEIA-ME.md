# NH Store (NH Fashion Factory)

Módulo separado da City e do Club. Está **desligado**: só aparece onde `config.js` tiver `loja: true`, e o banco só vende depois de `adm_store_config`.

## Ver funcionando
Siga `previa/LEIA-ME.md`. Direto do repositório: `MODULOS=<pasta>/x.js node previa/banco.mjs previa/banco.tar.gz` e depois `SITE=<raiz do repositório> MODULOS=<pasta>/x.js node previa/servidor.mjs` (`<pasta>` é onde você rodou `npm install` com o `previa/package.json`).

## Testes
- Banco: `sh testes/banco.sh 5491 /tmp/nhlojapg && PORTA=5491 node --test testes/loja.test.mjs` (precisa do PostgreSQL 16).
- Navegador, com a prévia recém-iniciada em 8080: `U=http://localhost:8080 node testes/navegador-demonstracao.mjs` e, com banco novo, `node testes/navegador-casos.mjs` (precisa do Playwright).

## Ligar e desligar
1. Banco: `supabase/migrations/20270101220000_nh_store.sql`. Nasce com loja, compra e comissão desligadas.
2. Publique a página antes do banco: uma página antiga em cache não conhece a linha "NH Store" do extrato.
3. Desligar só a comissão, as compras ou a loja: painel, aba NH Store. Esconder tudo da página: apague `loja` do `config.js`.
4. Remover do banco: `desfazer_nh_store.sql`. Ele só serve antes da primeira venda de verdade; depois, desligue pelo painel para não perder pedidos.
5. Ao publicar, suba a versão do cache em `sw.js`.

## Roupas
`corpos.py` faz os dois corpos, `roupas.py` as peças (corte, pano simulado no Blender, pintura), `medir.py` mede o caimento em movimento, `leve.mjs` compacta, `miniaturas.mjs` fotografa e `lote.mjs` monta o lote do painel. `garmentcode.py` traz moldes do GarmentCodeData, um por vez.
Limites para aprovar: até 12.000 triângulos e 900 KB por corpo; até 2% de pele aparecendo fora do lugar e até 6% da calça passando pela blusa em cada movimento.

### Acervo GarmentCodeData
Ordem: baixe um trecho de um lote em `libdrive.ethz.ch` (150 MB dão cerca de 100 peças; não precisa do conjunto inteiro), depois:
1. `registro.py` casa o corpo neutro do conjunto (`neutral_body/mean_all.obj`) com os nossos dois corpos. Só uma vez.
2. `tecidos.py` guarda o catálogo: número da peça, nome, preço, coleção, cor e estampa. Rode sozinho para refazer `acervo.json`.
3. `acervo.py` veste cada peça nos dois corpos, sem trabalho manual: redução, folga, caimento, pesos, bainha e pintura. Cerca de 15 segundos por peça e corpo.
4. `medir.py` reprova o que atravessa o corpo. Peça reprovada sai do catálogo.
Só servem blusas, calças, bermudas e saias separadas. Vestido e macacão do conjunto ainda não entram por aqui; os vestidos da loja vêm de `vestidos.py`.

### Moda feminina
- `vestidos.py` faz os vestidos e as blusas com decote (moldes CC0 do MakeHuman, vários de Margaret Toigo) e `calcados.py` os sapatos, modelados sobre o pé de cada corpo. Os dois geram sempre os corpos `m` e `f`. `feminino.json` é o catálogo que `lote.mjs` e `miniaturas.mjs` leem.
- Vestido entra como parte de cima, com o código começando em `vestido-` e `extras.inteira = 1`. `corpo.js` esconde a parte de baixo, e a loja tira uma quando a pessoa escolhe a outra. O banco não mudou.
- Salto: `extras.salto` é o ângulo do pé (radianos) e `extras.sola` quanto o corpo sobe. O `tick` e o `fixar` de `corpo.js` inclinam o pé e deixam os dedos no chão por cima de qualquer movimento. Quem mover os ossos por fora precisa passar por eles.
- Bota: `extras.cano` é a altura do cano. Por baixo de calça comprida, `corpo.js` mostra só o que fica fora da barra.
- Peça da coleção `feminino` abre no corpo 2 até a pessoa escolher o próprio corpo.
- Sapato modelado a partir do pé em repouso, plano. A sola é fechada em tiras de lado a lado para dobrar junto com os dedos.

### Tecido que se mexe
`pano_movel.py` entra antes do `leve.mjs`: grava em cada peça uma malha pequena (cerca de 600 pontos) e quanto cada ponto pode sair do lugar. `loja/pano.js` simula essa malha no aparelho (peso, balanço, dobra, corpo como obstáculo) e a placa de vídeo leva o movimento à roupa inteira. Não usa biblioteca de fora.
Níveis: 2 completo, 1 leve, 0 desligado. Baixa sozinho quando passa de 4 ms por quadro ou o aparelho fica abaixo de 25 quadros; "Imagem leve" desliga. Em cena com muitos personagens use `criarCorpo({ tecido: false })`.

Roupa nas partidas e no menu: `look.js` (na raiz) veste o corpo da loja e traz os movimentos dos operadores. `maos.mjs` liga os dedos ao corpo (`maos.{m,f}.bin`): rode de novo sempre que `corpo.{m,f}.glb` mudar, senão a roupa deixa de aparecer na arena.

Pacotes: dados do MakeHuman em `ara3d-data` 1.4.0 (npm); `meshoptimizer` para Python (pip).
