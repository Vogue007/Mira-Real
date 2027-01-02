# Créditos de modelos 3D

Modelos de terceiros, todos do Sketchfab com licença CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
Alterações em todos: texturas reduzidas para 1024 px em WebP, malha comprimida (meshopt) e modelo girado para o cano apontar para -X.

- `models/rifle.glb` (Rifle): **Modern Sniper Rifle | Free Lowpoly** por Vlasov Daniil
  https://sketchfab.com/3d-models/modern-sniper-rifle-free-lowpoly-45c99509f1ee4c2a8c9c3336d3e2ff5a
- `models/smg.glb` (Submetralhadora): **Low Poly MPXSD** por samanthacford
  https://sketchfab.com/3d-models/f1a48dc433354e018e569d5d695567ab
- `models/carbine.glb` (Carabina): **Q Honey Badger [remake!] [Ver 1.4]** por Andruxa-snajper (também endireitado 14,6° no eixo do cano)
  https://sketchfab.com/3d-models/f9e76a3ea1e54ed49d4a7343925906ad

Os demais modelos (pistolas, personagens, granada, caixa de munição) foram gerados pelo dono do jogo no Meshy.

Do Fab (fab.com), gratuito:
- `models/arms_m4.glb` (Fuzil M4 + braços com luva e animações de tiro, recarga e sacar): **M4 - FPS Weapon Animations Pack FREE (v.1)** por BarcodeGames
  https://www.fab.com/listings/38da8f1e-cb54-4cda-beb1-6e55642a55a9
  Alterações: texturas 1024 px WebP, malha comprimida (meshopt). Os mesmos braços seguram as outras armas no jogo.

Código:
- `holo.js` (cartões holográficos dos personagens e das skins): efeito de película e paralaxe adaptado do **RuiC-card-skill** por HRuiCcc, licença MIT
  https://github.com/HRuiCcc/RuiC-card-skill
  Copyright (c) 2026 HRuiCcc. A licença MIT pede que este aviso acompanhe o código; ele também está no topo de holo.js.
  As camadas dos cartões (assets/cards/) foram renderizadas a partir dos modelos do próprio jogo.
- `assets/vendor/meshopt_simplifier.js` (versões leves dos personagens e armas vistos de longe): **meshoptimizer** por Arseny Kapoulkine, licença MIT
  https://github.com/zeux/meshoptimizer (texto em licenses/meshoptimizer.txt)
- `assets/vendor/effekseer/` (motor dos efeitos de explosão, impacto e disparo): **Effekseer 1.80.8 para WebGL**, Effekseer Project, licença MIT
  https://github.com/effekseer/Effekseer (texto em licenses/effekseer.txt)
  Os efeitos e as texturas de `assets/fx/` foram feitos para o jogo (veja `tools/fx`).

## Vale Verde 330 m, Obelisco e Campo de Honra (`assets/honor/`)
- Texturas de chão, pedra, madeira, telhado, folhas e céu: **ambientCG** (https://ambientcg.com), licença CC0 1.0 (domínio público). Recortadas, recoloridas e compactadas em WebP por nós.
- Modelos do mapa, obelisco, praça, cúpula, magia e todos os sons do Campo de Honra: criados por código neste projeto, sem material de terceiros.

## Vozes de dor (`assets/voz/`)
Gravações reais do Freesound, obtidas pela coleção FSD50K. Alterações em todas: trechos recortados, volume igualado e conversão para MP3.
- Voz feminina (`f1` a `f5`, `f-queda`): **dying female** (https://freesound.org/s/345049/) e **dying coughs** (https://freesound.org/s/326891/) por **11linda**, licença CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/)
- Voz masculina (`m1` a `m5`, `m-queda`): **human grunts 2** (https://freesound.org/s/218894/) por **Halgrimm**, licença CC0 1.0 (domínio público)
- Morro do Sol e Área Industrial (`morro-map.js`, `industrial-map.js`): fachadas, reboco, asfalto, chapas e folhas de palmeira geradas por código neste projeto (`tools/mapas`), junto com as texturas CC0 acima.
- Comércios do Morro do Sol e veículos (`morro-shops.js`, `honor-vehicles.js`): modelos feitos por código neste projeto; letreiros, produtos e cartazes desenhados em `tools/mapas/comercio.py`, com nomes inventados. Letras: Lilita One, Pacifico, Bebas Neue e Lobster (OFL 1.1) e Permanent Marker (Apache 2.0).

## Sons (`assets/sfx/`) e som em 3D
- `assets/vendor/steam-audio/` (de onde vem cada som): **Steam® Audio**, Copyright 2017 – present, Valve Corp., licença Apache 2.0. Steam® é marca da Valve Corporation. Versão para navegador do pacote **three-steam-audio** 0.1.0-beta.3 por 藍+85CD (kwaa), Apache 2.0
  https://github.com/ValveSoftware/steam-audio · https://github.com/kwaa/three-steam-audio (textos em licenses/steam-audio.txt e licenses/steam-audio-terceiros.md). O `processor.js` é nosso.
- `assets/vendor/tone/` (músicas criadas por código, usado por `music.js`): **Tone.js** 15.1.22 por Yotam Mann, licença MIT (licenses/tone.txt)
- `tools/sons/jsfxr/` (gerador de efeitos): **jsfxr** 1.4.1, domínio público (licenses/jsfxr.txt)
- Efeitos: camadas feitas no jsfxr misturadas (`tools/sons`) com gravações CC0 1.0 do Freesound, obtidas pela coleção FSD50K: granadas M67 (67469, 67470, 67473) e explosão (182429) por **qubodup**; metal (54850) por **qubodup** e (259553) por **nicktermer**; bala na parede (267341) por **coolguy244e**; pés no chão (421141) por **GiocoSound** e (422751) por **KieranKeegan**. Endereço de cada uma: https://freesound.org/s/<número>/

## Skins de arma (`assets/skins/`)
- Cartas e artes das 24 skins: coleção enviada pelo dono do projeto (dezembro de 2026). As camadas da holografia saem delas (`tools/skins/camadas.py`).
- Desenhos das pinturas nas armas (`assets/skins/pintura/NN.webp`): gerados por código neste projeto (`tools/skins/padroes.py`). Os decalques `_d` das skins 13, 17, 18, 19, 20, 21 e 22 são recortes dessas mesmas artes; os da 23 e da 24 são desenhados por código.
- Letras impressas nas cartas: Barlow Condensed e DM Sans (SIL OFL 1.1).

Club 18+ (pasta `club/`):
- Texturas de madeira, couro, concreto e metal, céu e plantas: **Poly Haven** (https://polyhaven.com), licença CC0: wood_planks, black_painted_planks, oak_wood_planks, brown_leather, brushed_concrete_03, box_profile_metal_sheet, the_sky_is_on_fire, pachira_aquatica_01, anthurium_botany_01. O mármore preto foi gerado por código.
- DJ, atendente, frequentadores e movimentos capturados: **Microsoft Rocketbox Avatar Library**, Copyright (c) 2020 Microsoft, licença MIT (texto em licenses/microsoft-rocketbox.txt), via `codepawl/rocketbox-*-glb` no Hugging Face. Alterações: malhas e texturas reduzidas, movimentos adaptados aos operadores do jogo.
- `club/vendor/mediasoup-client.js` (voz): **mediasoup-client**, licença ISC (texto em licenses/mediasoup-client.txt).
- Salão, luz pré-calculada e a música `set-teste.mp3` foram feitos para o jogo (veja `tools/club`). As outras quatro músicas do Club (`orla`, `baile`, `bossa` e `neon`) também foram geradas por código para o jogo, em `tools/club/faixas.py`, sem amostras de terceiros.

NeewHonor City (pasta `city/`, feita com `tools/city`):
- Prédios, praça, fonte, móveis, palmeiras, ipês, mar, calçada portuguesa e luz pré-calculada: modelados por código neste projeto. Emblema, logotipo e artes da marca: enviados pelo dono do projeto.
- Dois manequins, carro, moto, iate e poltrona de tatuagem: gerados no **Meshy** (https://www.meshy.ai) com a conta do dono do projeto em 01/01/2027, a partir de descrições e de recortes das imagens de referência dele. Uso conforme o plano da conta.
- Cadeira de barbeiro (BarberShopChair_01), texturas de paralelepípedo, granito, reboco, concreto, telha, deck e rocha e o céu (the_sky_is_on_fire): **Poly Haven** (https://polyhaven.com), CC0.
- Bicicleta: **"Bicycle ^^"** por pot4tochip, CC BY 4.0, https://sketchfab.com/3d-models/467c6873188044ee85066fa3cea957f5. Capacete: **"motorcycle helmet classic"** por zeleniy89, CC BY 4.0, https://sketchfab.com/3d-models/a4d4ef2f17c843828cf24d538a9edbd3. Os dois via `codepawl/objaverse-clean-glb`; malhas reduzidas e cores trocadas.
- Pessoas do cenário e movimento de andar (`city/assets/gente`, `andar.bin`): **Microsoft Rocketbox**, Copyright (c) 2020 Microsoft, MIT (licenses/microsoft-rocketbox.txt); malhas e texturas reduzidas.
- Cupê, bugue e scooter do NH Motors (`city/assets/veiculos`): desenhos originais, sem marca real, gerados no **Meshy** com a conta do dono do projeto em 01/01/2027 (`tools/city/veiculos.mjs`).

NH Barber, NH Ink e NH Dance (pasta `estilo/`, feita com `tools/estilo`):
- Cabelos em malha: **MakeHuman** e comunidade MakeHuman, CC0 1.0, pelo pacote `ara3d-data` 1.4.0. Cortes rentes, barbas, cores, encaixe e redução feitos neste projeto.
- Parte dos desenhos de tatuagem usa ícones de **game-icons.net** (Lorc, Delapouite e colaboradores), CC BY 3.0, https://creativecommons.org/licenses/by/3.0/, redesenhados com textura de tinta, cores e composição; a lista está em `tools/estilo/desenhos.py`. Os demais foram feitos por código neste projeto.
- Danças novas (`dancas.bin`): movimentos da biblioteca do **Meshy**, com a conta do dono do projeto em 01/01/2027, adaptados aos corpos do jogo.

NH Store (pasta `loja/`):
- Corpos, cabelos e moldes das outras peças: **MakeHuman** (http://www.makehumancommunity.org), licença CC0 1.0, por Data Collection AB, Joel Palmius e Jonas Hauquier. Corte, folga, pintura, pesos e redução feitos neste projeto (`tools/loja`). A autoria de cada peça também está no painel e em `loja/assets/lote.json`.
- Moldes dos vestidos e de parte das blusas com decote: **Margaret Toigo**, para o MakeHuman Community, licença CC0 1.0. Corte, decote, folga, caimento, tecidos e estampas feitos neste projeto (`tools/loja/vestidos.py`). Os sapatos femininos foram modelados pela NH (`tools/loja/calcados.py`).
- Movimentos de dança e sentar: os mesmos do Club (Microsoft Rocketbox, MIT).
- Fachada, provador e miniaturas: feitos no projeto a partir da arte da marca enviada pelo dono.
- Moldes das peças cujo `source_id` começa com `garmentcodedata:` em `loja/assets/lote.json`: **GarmentCodeData** v2, por Maria Korosteleva, Timur Levent Kesdogan, Fabian Kemper, Stephan Wenninger, Jasmin Koller, Yuhan Zhang, Mario Botsch e Olga Sorkine-Hornung (ETH Zurich), https://doi.org/10.3929/ethz-b-000690432, licença CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Alterações: ajuste aos dois corpos da NH, malha reduzida, novo caimento, bainha, pesos no esqueleto do jogo, cores e estampas próprias. A loja mostra esse crédito em cada peça. O simulador NvidiaWarp-GarmentCode não foi usado.
- Estampas (folhagem, hibisco, neon NH e demais): desenhadas por código neste projeto (`tools/loja/tecidos.py`, `tools/loja/roupas.py`).

## NH Avatar Studio

- Quatro modelos de exemplo do ambiente de teste (Rafael, Bianca, Caio e Lia) e suas miniaturas: **Microsoft Rocketbox Avatar Library**, Copyright (c) 2020 Microsoft, licença MIT (texto em licenses/microsoft-rocketbox.txt). Alterações: ossos renomeados, malha e texturas reduzidas.
- Estúdio, guitarra, copo, paisagem e anéis: feitos por código para o jogo. Jaquetas da prateleira: peças da NH Store.
- `city/assets/casa/` (apartamento da NH Residence): poltrona, mesa de centro, aparador, luminárias, vasos, mesinha e plantas do **Poly Haven**, licença CC0 (modern_coffee_table_01, mid_century_lounge_chair, modern_wooden_cabinet, modern_ceiling_lamp_01, side_table_01, ceramic_vase_01 e 03, potted_plant_01, 02 e 04, pachira_aquatica_01). Sala, sofá, tapete e luz foram feitos para o jogo (`tools/city/apartamento.py`).

## Sons das telas de resultado

`assets/sfx/vitoria.mp3` e `assets/sfx/derrota.mp3` vieram no pacote de desenho "NeewHonor Resultados", enviado pelo dono do jogo em 2027-01-02.

## Personagens prontos

`models/chars/` leo, ryo, hana, vex, dante, valentina, kito, zuri e tox, e seus retratos em `assets/equip/`: modelos feitos no Meshy e enviados pelo dono do jogo em 2027-01-02, que declarou ser o autor dos nove. Alterações: malha e texturas reduzidas, esqueleto e os movimentos dos operadores (`tools/personagens/`).
