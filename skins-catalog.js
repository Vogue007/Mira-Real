// Coleção de skins da Temporada 1. Fonte única para a aba Skins, as cartas e a pintura das armas.
// "code" é o identificador permanente: não mudar. Os cinco primeiros são os itens que já existem no servidor.
// Posse, preço e skin equipada vêm sempre do servidor. Uma skin que o servidor ainda não conhece aparece como "Em breve".
// paint: size = tamanho do desenho em metros; rough/metal = brilho; glow = [início, fim, força] das partes acesas; iri = reflexo que muda com o ângulo; motif = desenho principal na lateral.
(function () {
  const R = ['', 'Comum', 'Incomum', 'Rara', 'Épica', 'Lendária', 'Super-rara'];
  const L = [
    ['', '01', 'Original', '#dae6f5', 1, 'silver', 'Branco fosco, grafite e a assinatura de fábrica.', null],
    ['skin_camo', '02', 'Camuflada', '#b9df72', 2, 'silver', 'Folhagem quebrada em três tons de verde.', { size: .3, rough: .82, metal: .05 }],
    ['skin_neon', '03', 'Neon', '#46edff', 3, 'pearl', 'Circuitos de luz fria sobre fibra de carbono.', { size: .26, rough: .35, metal: .35, glow: [.55, .95, 1.1] }],
    ['skin_gold', '04', 'Ouro', '#ffd16a', 4, 'gold', 'Metal espelhado e detalhes em preto acetinado.', { size: .4, rough: .2, metal: 1 }],
    ['skin_recruit', '05', 'Recrutador', '#ff6d6a', 3, 'pearl', 'Vermelho de comando com insígnias em branco.', { size: .2, rough: .42, metal: .25 }],
    ['skin_duna_v1', '06', 'Duna', '#edca96', 1, 'silver', 'Areia e argila em camuflagem digital.', { size: .3, rough: .85, metal: .05 }],
    ['skin_geada_v1', '07', 'Geada', '#a2f5ff', 2, 'silver', 'Cristais de gelo sobre azul profundo.', { size: .24, rough: .22, metal: .3 }],
    ['skin_glitch_v1', '08', 'Glitch', '#f187ff', 2, 'pearl', 'Cortes de magenta no cromo violeta.', { size: .3, rough: .28, metal: .5, glow: [.85, 1, .35] }],
    ['skin_interdicao_v1', '09', 'Interdição', '#ffdf52', 2, 'silver', 'Fibra escura com faixas de segurança industriais.', { size: .26, rough: .6, metal: .1 }],
    ['skin_sakura_v1', '10', 'Sakura', '#ffb1d5', 3, 'pearl', 'Pétalas de cerejeira sobre cerâmica clara.', { size: .24, rough: .3, metal: .05 }],
    ['skin_tigre_v1', '11', 'Tigre', '#ff973a', 3, 'pearl', 'Listras negras rompem o laranja intenso.', { size: .24, rough: .45, metal: .1 }],
    ['skin_magma_v1', '12', 'Magma', '#ff763f', 3, 'pearl', 'Basalto negro com fendas de lava viva.', { size: .24, rough: .8, metal: .1, glow: [.55, .95, 1.5] }],
    ['skin_mare_v1', '13', 'Maré Alta', '#68e4e8', 3, 'pearl', 'Ondas em azul e marfim, como uma gravura antiga.', { size: .26, rough: .4, metal: .05, motif: 1 }],
    ['skin_toxica_v1', '14', 'Tóxica', '#c6ff3d', 4, 'pearl', 'Tinta ácida escorre sobre o preto.', { size: .24, rough: .5, metal: .1, glow: [.6, .9, .55] }],
    ['skin_azulejo_v1', '15', 'Azulejo', '#9dbdff', 4, 'pearl', 'Louça branca pintada à mão em azul.', { size: .17, rough: .16, metal: .05 }],
    ['skin_prisma_v1', '16', 'Prisma', '#f0b8ff', 4, 'pearl', 'A cor muda conforme a luz passa.', { size: .3, rough: .14, metal: .75, iri: .75 }],
    ['skin_basilisco_v1', '17', 'Basilisco', '#57f0ac', 5, 'gold', 'Escamas esmeralda com bordas de ouro.', { size: .2, rough: .3, metal: .5, motif: 1 }],
    ['skin_nebulosa_v1', '18', 'Nebulosa', '#b48cff', 4, 'pearl', 'Estrelas e poeira cósmica em violeta.', { size: .3, rough: .3, metal: .3, glow: [.6, 1, .7], motif: 1 }],
    ['skin_serafim_v1', '19', 'Serafim', '#ffe2a6', 5, 'gold', 'Penas de marfim com fios de ouro.', { size: .2, rough: .35, metal: .25, motif: 1 }],
    ['skin_oni_v1', '20', 'Oni', '#ff5964', 5, 'pearl', 'Máscara de guerra entre flores rubras.', { size: .24, rough: .4, metal: .2, motif: 1 }],
    ['skin_tempestade_v1', '21', 'Tempestade', '#b17cff', 5, 'pearl', 'Raios violeta correm pelo metal escuro.', { size: .26, rough: .35, metal: .4, glow: [.5, .95, 1.5], motif: 1 }],
    ['skin_leviata_v1', '22', 'Leviatã', '#68ffee', 6, 'pearl', 'Escamas abissais acendem sob a espuma do mar.', { size: .2, rough: .24, metal: .55, glow: [.8, 1, .8], iri: .22, motif: 1 }, 'agua'],
    ['skin_fenix_v1', '23', 'Fênix Solar', '#ffa151', 6, 'gold', 'Penas em brasa renascem no metal rubro.', { size: .2, rough: .3, metal: .45, glow: [.9, 1, .5], motif: 1 }, 'brasa'],
    ['skin_obelisco_v1', '24', 'Obelisco', '#ffda79', 6, 'gold', 'Mármore negro e fendas de ouro. A torre da arena em suas mãos.', { size: .22, rough: .22, metal: .35, glow: [.6, .95, .8], motif: 1 }, 'ouro'],
  ];
  window.NHSKINS = L.map(([code, num, name, cor, level, finish, desc, paint, fx]) => ({ code, num, name, cor, level, rarity: R[level], finish, desc, paint, fx }));
})();
