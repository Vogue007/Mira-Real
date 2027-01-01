// O que existe na NH Barber, na NH Ink e na NH Dance: só a parte visual. Preço e o que já é da pessoa vêm sempre da conta.
// tipo malha = cabelo modelado; tipo rente = fios em camadas sobre a pele (mm): lado, topo, y de início e fim da passagem.
export const CORTES = {
  corte_raspado: { nome: 'Raspado', rente: { lado: 1.2, topo: 1.8, de: 0, ate: .1 } }, corte_militar: { nome: 'Militar', rente: { lado: 1.6, topo: 7, de: .045, ate: .1 } },
  corte_degrade: { nome: 'Degradê na régua', rente: { lado: .3, topo: 11, de: .03, ate: .112, some: .05 } }, corte_degrade_alto: { nome: 'Degradê alto', rente: { lado: .2, topo: 15, de: .062, ate: .12, some: .085 } },
  corte_moicano: { nome: 'Moicano', rente: { lado: .6, topo: 26, de: .05, ate: .1, faixa: .026 } }, corte_black: { nome: 'Black curto', rente: { lado: 15, topo: 24, de: .0, ate: .11, cacho: 1 } },
  corte_social: { nome: 'Social', malha: 'short02' }, corte_texturizado: { nome: 'Texturizado', malha: 'short01' }, corte_tigela: { nome: 'Franja reta', malha: 'short03' }, corte_crespo: { nome: 'Crespo curto', malha: 'culturalibre_hair_02' }, corte_nago: { nome: 'Nagô curto', malha: 'afro01' },
  corte_dread: { nome: 'Dread longo', malha: 'culturalibre_hair_01' }, corte_coque: { nome: 'Coque', malha: 'rehmanpolanski_hair_bun_brown' }, corte_rabo: { nome: 'Rabo de cavalo', malha: 'ponytail01' }, corte_liso: { nome: 'Liso longo', malha: 'long01' },
  corte_chanel: { nome: 'Chanel de lado', malha: 'bob02' }, corte_bob: { nome: 'Bob reto', malha: 'toigo_blunt_bob' }, corte_franja: { nome: 'Bob com franja', malha: 'toigo_curled_under_bob_with_bangs' }, corte_tranca: { nome: 'Trança lateral', malha: 'braid01' }, corte_trancado: { nome: 'Coque trançado', malha: 'elvs_reverse_french_braid_bun' },
};
// campo: 1 barba cheia, 2 cavanhaque; topo/lado em mm
export const BARBAS = {
  barba_porfazer: { nome: 'Por fazer', campo: 1, mm: .9, cheio: .55 }, barba_baixa: { nome: 'Baixa alinhada', campo: 1, mm: 3, cheio: 1 }, barba_cheia: { nome: 'Cheia', campo: 1, mm: 11, queixo: 9, cheio: 1 },
  barba_cavanhaque: { nome: 'Cavanhaque', campo: 2, mm: 5, queixo: 6, cheio: 1 }, barba_bigode: { nome: 'Bigode', campo: 2, mm: 6, cheio: 1, bigode: 1 },
};
export const CORES = { preto: ['Preto', '#15100e'], castanho: ['Castanho', '#2c1a10'], mel: ['Mel', '#6b4322'], ruivo: ['Ruivo', '#7a2a10'], loiro: ['Loiro', '#b48a4c'], platinado: ['Platinado', '#cfc6b4'], grisalho: ['Grisalho', '#77746f'], vinho: ['Vinho', '#5a0f20'], rosa: ['Rosa', '#c0447c'], azul: ['Azul', '#1b4a9a'], verde: ['Verde', '#1c7a4c'], roxo: ['Roxo', '#5a2b91'] };
// n = posição no quadro de desenhos; faixa = dá a volta no membro
export const DESENHOS = Object.fromEntries([['nh', 'Emblema NH'], ['tigre', 'Tigre'], ['leao', 'Leão coroado'], ['adaga', 'Adaga e rosa'], ['dragao', 'Dragão'], ['corvo', 'Corvo'], ['lotus', 'Lótus'], ['bussola', 'Bússola'], ['beijaflor', 'Beija-flor'], ['cobra', 'Cobra'], ['caveira', 'Caveira e rosas'], ['escorpiao', 'Escorpião'], ['aguia', 'Águia'], ['oni', 'Oni'], ['samurai', 'Samurai'], ['tucano', 'Tucano'], ['ancora', 'Âncora'], ['rio', 'Pão de Açúcar'], ['mandala', 'Mandala'], ['honor', 'Honor'], ['rosa', 'Rosa'], ['calcadao', 'Calçadão', 1], ['tribal', 'Tribal', 1], ['geo', 'Geométrica', 1], ['linhas', 'Linhas', 1]].map(([k, nome, faixa], n) => ['tattoo_' + k, { nome, n, ...(faixa && { faixa: 1 }) }]));
// osso de = início do membro, ate = fim; raio em metros; lado = direção do centro do desenho; meio = altura inicial; t = limites ao longo do membro; roupa = peça que costuma cobrir
export const LUGARES = {
  ante_e: { nome: 'Antebraço esquerdo', de: 'LeftForeArm', ate: 'LeftHand', raio: .042, lado: [.5, .25, 1], meio: .12, t: [0, .24], tam: .115, roupa: 'top' }, ante_d: { nome: 'Antebraço direito', de: 'RightForeArm', ate: 'RightHand', raio: .042, lado: [-.5, .25, 1], meio: .12, t: [0, .24], tam: .115, roupa: 'top' },
  braco_e: { nome: 'Braço esquerdo', de: 'LeftArm', ate: 'LeftForeArm', raio: .056, lado: [1, .3, .35], meio: .11, t: [-.01, .25], tam: .15, roupa: 'top' }, braco_d: { nome: 'Braço direito', de: 'RightArm', ate: 'RightForeArm', raio: .056, lado: [-1, .3, .35], meio: .11, t: [-.01, .25], tam: .15, roupa: 'top' },
  pescoco: { nome: 'Pescoço', de: 'Neck', ate: 'Head', raio: .06, lado: [1, 0, .6], meio: .055, t: [-.02, .1], tam: .08, roupa: '' },
  coxa_e: { nome: 'Coxa esquerda', de: 'LeftUpLeg', ate: 'LeftLeg', raio: .085, lado: [.7, 0, 1], meio: .27, t: [.16, .42], tam: .2, roupa: 'bottom' }, coxa_d: { nome: 'Coxa direita', de: 'RightUpLeg', ate: 'RightLeg', raio: .085, lado: [-.7, 0, 1], meio: .27, t: [.16, .42], tam: .2, roupa: 'bottom' },
  canela_e: { nome: 'Panturrilha esquerda', de: 'LeftLeg', ate: 'LeftFoot', raio: .055, lado: [1, 0, -.35], meio: .15, t: [.02, .36], tam: .15, roupa: 'bottom' }, canela_d: { nome: 'Panturrilha direita', de: 'RightLeg', ate: 'RightFoot', raio: .055, lado: [-1, 0, -.35], meio: .15, t: [.02, .36], tam: .15, roupa: 'bottom' },
};
export const DANCAS = { // gratis = já fazem parte do jogo; clip = nome do movimento
  dance1: { nome: 'Gingado', gratis: 1, clip: 'dance1' }, dance2: { nome: 'Balanço', gratis: 1, clip: 'dance2' }, dance3: { nome: 'Festa', gratis: 1, clip: 'dance3' },
  danca_samba: { nome: 'Samba no pé', clip: 'samba' }, danca_passinho: { nome: 'Passinho', clip: 'passinho' }, danca_hiphop: { nome: 'Hip hop', clip: 'hiphop' }, danca_step: { nome: 'Step', clip: 'step' }, danca_leve: { nome: 'Mão no alto', clip: 'leve' }, danca_ritmo: { nome: 'No ritmo', clip: 'ritmo' }, danca_vitoria: { nome: 'Vitória', clip: 'vitoria' },
};
export const MAX_TATS = 6, VISUAL = { hair: '', hairColor: 'castanho', beard: '', beardColor: '', tats: [] };
