// Mapa da NeewHonor City: lugares, portas, pontos de volta e pessoas do cenário. Metros; a fonte fica em (0, 0), a baía em -z.
// yaw 0 olha para -z (norte). Para mudar uma entrada ou o ponto de volta, mexa só aqui.
export const COSTA = [[53, 46], [53, -4], [44, -20], [44, -42], [-58, -42], [-58, 46]], MAR = -1.6, RAIO = .3, ANDAR = 1.55, CORRER = 3.9;
export const INICIO = { x: 0, z: 36, yaw: 0 }, PRACA = { x: 0, z: 13.2, yaw: 0 }, SOL = 24 * Math.PI / 180, PAO = 13 * Math.PI / 180;
// câmera da imagem 01 (vista do alto) e das outras referências: posição e ponto de mira
export const VISTAS = { cidade: [[0, 14.5, 47], [0, 1.5, 0], 58], lojas: [[-3.6, 1.7, 44.5], [-8.8, 3, 27], 60], avatar: [[-23.6, 2, 18.4], [-33.4, 3.5, 7.6], 70], danca: [[-12.4, 5.55, 22.6], [-20.6, 5.35, 15.6], 76], arena: [[-22.5, 1.75, 2.6], [-29.6, 5.1, -22], 66], motors: [[47.7, 1.8, 42.5], [41.2, 4.6, 14], 64], club: [[10.4, 1.75, 2.4], [17.6, 3.7, -12], 62] };
const rad = Math.PI / 180;
// p = posição e giro do prédio; porta e volta em metros dentro do prédio (z para fora da fachada); dentro = caixa do interior [x0, x1, z0, z1, piso]
const L = (id, nome, p, porta, volta, dentro, mais) => { const c = Math.cos(p[2] * rad), s = Math.sin(p[2] * rad), w = ([x, z]) => [p[0] + x * c + z * s, p[1] - x * s + z * c]; return { id, nome, p, porta: w(porta), volta: [...w(volta), Math.atan2(-s, -c)], dentro, mundo: w, local: (x, z) => { const a = x - p[0], b = z - p[1]; return [a * c - b * s, a * s + b * c]; }, ...mais }; };
export const LUGARES = [
  L('store', 'NH Store', [-11, 35.25, 90], [3.4, .2], [3.4, 1.7], [-4.5, 4.5, -9.5, 0, 0], { acao: 'Ver catálogo', texto: 'Roupas e acessórios da marca.' }),
  L('barber', 'NH Barber', [-11, 27.25, 90], [.6, .1], [.6, 1.7], [-3, 3, -9, 0, 0], { acao: 'Ver cortes', texto: 'Corte, barba e cor para o seu personagem.' }),
  L('ink', 'NH Ink', [-11, 19.5, 90], [1.1, .1], [1.1, 1.7], [-4.4, 4.4, -11, 0, 0], { acao: 'Ver desenhos', texto: 'Tatuagens para o seu personagem.' }),
  L('dance', 'NH Dance', [-11, 19.5, 90], [5.5, -.6], [5.5, 1.1], [-4.4, 4.4, -11, 0, 3.85], { acao: 'Experimentar dança', texto: 'Estúdio no andar de cima da NH Ink. Suba a escada iluminada.', rota: [5.5, .6] }),
  L('avatar', 'Avatar Studio', [-33, 9, 62], [0, 7.4], [0, 9.6], [-5.3, 5.3, -5.3, 5.3, 0], { acao: 'Conhecer o estúdio', texto: 'Personalização do seu operador.' }),
  L('arena', 'NH Arena', [-39, -22, 24], [0, 9.9], [0, 15.4], [-8.8, 8.8, -4, 8.5, 1.05], { acao: 'Escolher partida', texto: 'As partidas do jogo, com as mesmas regras e salas do lobby.' }),
  L('arsenal', 'Arsenal', [-12.8, -19.2, -50], [0, .1], [0, 1.9], [-4.5, 4.5, -7.5, 0, 0], { acao: 'Abrir meu arsenal', texto: 'As armas e skins que já são suas.' }),
  L('motors', 'NH Motors', [41.5, 31, 90], [5.75, .1], [5.75, 1.7], [-6.9, 6.9, -10.4, 0, 0], { acao: 'Ver veículos', texto: 'Vitrine de carros e motos. Pista em breve.' }),
  L('residence', 'NH Residence', [39.5, 12, 90], [1.5, -.6], [1.5, 6.6], null, { acao: 'Visitar o apartamento', texto: 'O endereço dos jogadores na orla.' }),
  L('club', 'Club 18+', [18, -12, -30], [0, 1.1], [0, 4.4], null, { acao: 'Entrar no Club', texto: 'Só para maiores de 18 anos, com a verificação de idade aprovada.' }),
  { id: 'praca', nome: 'Praça central', volta: [0, 13.2, 0], texto: 'A fonte com o emblema.' }, { id: 'marina', nome: 'Marina', volta: [46.2, -11.4, -60 * rad], texto: 'Píer com vista para o Pão de Açúcar.' },
];
// onde a pessoa fica durante a prova de corte, tatuagem e dança: metros dentro do prédio, altura do piso e giro
export const PROVA = { barber: { em: [1, -6.3], y: .03, yaw: 0 }, ink: { em: [-2.2, -7.6], y: .03, yaw: 0 }, dance: { em: [1, -5], y: 3.88, yaw: -90, instrutor: [.3, -1.25] } };
export const LUGAR = Object.fromEntries(LUGARES.map(l => [l.id, l]));
// Figurantes do cenário: não são jogadores. rota = passeia entre pontos; mesa/banco = sentado; em = parado dentro de um prédio. core = aparece também na qualidade leve.
const G = 'city/assets/gente/';
export const GENTE = [
  { m: G + 'mg', em: ['club', -2.6, 1.25, .45, 0], clipes: ['idle_m', 'look_m'], core: 1 }, { m: G + 'mh', em: ['club', 2.45, 1.25, .45, 0], clipes: ['idle_m', 'look_m'], core: 1 },
  { m: G + 'm10', rota: [[-3.4, 30], [-13, 9.5], [-20.5, 11.5], [-15, -8], [0, -11], [4, 14]], core: 1 }, { m: G + 'f11', rota: [[3, 24], [12.5, 4], [9.5, -6], [-9, -7], [-10.5, 4.5], [-3, 21]], core: 1 }, { m: 'f1', rota: [[-8.6, 36], [-8.6, 25], [-10, 8], [0, 10.5], [8.8, 24], [8.6, 33]], core: 1 },
  { m: G + 'm11', rota: [[49, 38], [48.8, 20], [48.6, 2], [30, -4], [30, 2], [48.4, 8]], core: 1 }, { m: G + 'f10', rota: [[-22, -2], [-6, -36], [30, -37], [41, -30], [8, -22]] }, { m: 'm1', rota: [[6, -36], [-25, -37.4], [-20, -12], [-9, -10]] },
  { m: 'f2', mesa: [0, 0], clipes: ['sit2_f'] }, { m: 'm2', mesa: [0, 2], clipes: ['sit_m'], core: 1 }, { m: 'f4', mesa: [2, 1], clipes: ['sit2_f'], core: 1 }, { m: G + 'm12', mesa: [7, 1], clipes: ['sit_m'] }, { m: 'f3', banco: 3, clipes: ['sit2_f'] },
  { m: 'm3', em: [null, -6.4, 9.2, 0, -1.107], clipes: ['talk_m', 'idle_m'] }, { m: G + 'f11', em: [null, -5.2, 8.6, 0, 2.034], clipes: ['talk_f', 'idle_f'] },
  { m: 'bar', em: ['barber', -.85, -4.15, .03, 0], clipes: ['work', 'idle_m'], perto: 1 }, { m: 'm1', em: ['barber', -1.5, -3.32, .03, 20], clipes: ['sit_m'], senta: .62, perto: 1 },
];
