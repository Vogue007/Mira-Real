// Comércios do Morro do Sol: um cômodo de verdade atrás da parede, com balcão, prateleiras, geladeira, toldo e letreiro.
// A parede continua sólida para o jogo (a caixa do mapa não muda), por isso o vão é sempre fechado por balcão, grade ou vitrine.
import * as THREE from 'three';
import { mix, smooth, rng, block } from './honor-kit.js?v=3';

export const OPENING = 2.3, DEPTH = 1.05, LINTEL = 2.2; // vão da frente, fundo do cômodo e altura da verga
const SHEET = 2048, SIGN = k => [k % 2 * 1024, (k >> 1) * 256, 1024, 256], FRIDGE = [0, 1024, 512, 1024], ROW = { bottles: [512, 1024, 1024, 256], packs: [512, 1280, 1024, 256], breads: [512, 1536, 1024, 256], meats: [512, 1792, 1024, 256] }, POSTER = k => [1536, 1024 + k * 256, 512, 256];
const RED = [[.62, .04, .035], [.9, .87, .8]], BLUE = [[.03, .2, .45], [.9, .87, .8]], GREEN = [[.05, .3, .12], [.9, .87, .8]], GOLD = [[.8, .48, .05], [.9, .87, .8]];
// sign: letreiro; rows: o que há em cada prateleira; front: balcão, vitrine ou grade; wall: cor de dentro.
const KINDS = [
  { sign: 0, rows: ['bottles', 'bottles', 'packs'], front: 'counter', fridge: 1, wall: [.62, .5, .34], tile: [.5, .1, .07], awning: RED, posters: [1, 3] },
  { sign: 1, rows: ['packs', 'packs', 'bottles'], front: 'grille', fridge: 1, wall: [.6, .66, .58], tile: [.55, .55, .5], awning: GREEN, posters: [0, 3], fruit: 1 },
  { sign: 2, rows: ['breads', 'breads', 'packs'], front: 'case', goods: 'breads', wall: [.72, .6, .4], tile: [.7, .66, .56], awning: GOLD, posters: [1] },
  { sign: 3, rows: ['meats'], front: 'case', goods: 'meats', wall: [.76, .76, .74], tile: [.78, .78, .76], awning: RED, posters: [0] },
  { sign: 4, rows: ['packs', 'bottles'], front: 'stand', wall: [.62, .64, .5], tile: [.3, .2, .1], awning: GREEN, posters: [0], fruit: 2 },
  { sign: 5, rows: ['packs', 'bottles'], front: 'counter', fridge: 1, wall: [.5, .56, .68], tile: [.08, .13, .3], awning: BLUE, posters: [1, 1] },
  { sign: 6, rows: ['bottles', 'bottles', 'bottles'], front: 'grille', fridge: 1, wall: [.52, .58, .62], tile: [.5, .52, .54], awning: BLUE, posters: [2, 3] },
];
const FRUIT = [[.85, .36, .03], [.62, .06, .04], [.16, .36, .05], [.86, .66, .06], [.3, .09, .24], [.55, .3, .08]];

export function createShops(K) {
  const { put, tiny, cards, flat, low } = K, conc = K.mat('concrete', 'concrete'), boards = K.mat('boards', 'boards', { color: 0xe6d6bd }), wood = K.mat('planks', 'planks', { color: 0xf0d8b8 }), plastic = flat('plastic'), cloth = flat('cloth', { side: THREE.DoubleSide, roughness: 1 }), iron = plastic, lit = K.M.lit ||= new THREE.MeshBasicMaterial({ vertexColors: true });
  // Recorte da folha de comércios, em pixels de 2048.
  const pic = (o, [x, y, w, h], W, H, lx, ly, lz, ry = 0, tone = [1, 1, 1], rx = 0, add = put) => { const g = new THREE.PlaneGeometry(W, H), U = g.attributes.uv; for (let i = 0; i < 4; i++) U.setXY(i, (x + mix(2, w - 2, U.getX(i))) / SHEET, 1 - (y + mix(h - 2, 2, U.getY(i))) / SHEET); add(o, g, cards('comercio'), tone, lx, ly, lz, rx, 0, ry); };
  const part = ([x, y, w, h], a, b) => [x + w * a, y, w * (b - a), h];
  // Letreiro: caixa com moldura, suportes e duas lâmpadas.
  function sign(o, k, W, lx, y, lz, ry = 0) {
    const H = W / 4, at = (a, d) => [lx + Math.cos(ry) * a + Math.sin(ry) * d, lz - Math.sin(ry) * a + Math.cos(ry) * d], box = (w, h, d, c, a, b, e, m = iron, add = put) => { const [x, z] = at(a, e); add(o, new THREE.BoxGeometry(w, h, d), m, c, x, y + b, z, 0, 0, ry); };
    box(W, H, .1, [.09, .09, .09], 0, 0, .07); const [px, pz] = at(0, .125); pic(o, SIGN(k), W - .06, H - .05, px, y, pz, ry); for (const s of [-1, 1]) { box(W + .06, .045, .13, [.3, .3, .29], 0, s * H / 2, .075); box(.045, H + .06, .13, [.3, .3, .29], s * W / 2, 0, .075); if (low) continue; box(.025, .025, .42, [.1, .1, .1], s * W * .28, H / 2 + .1, .24, iron, tiny); box(.16, .07, .12, [.12, .12, .12], s * W * .28, H / 2 + .08, .45, iron, tiny); box(.13, .02, .09, [1, .86, .55], s * W * .28, H / 2 + .04, .45, lit, tiny); }
  }
  // Toldo de lona listrada, com armação e babado.
  function awning(o, W, lx, y, lz, [a, b]) {
    const n = low ? 5 : 9, w = W / n, out = .95, drop = .42, tilt = Math.atan2(drop, out), L = Math.hypot(out, drop);
    for (let i = 0; i < n; i++) { const c = i % 2 ? b : a, x = lx + (i + .5) * w - W / 2, g = new THREE.PlaneGeometry(w, L, 1, low ? 1 : 3), P = g.attributes.position; for (let q = 0; q < P.count; q++) P.setZ(q, -.05 * Math.sin((P.getY(q) / L + .5) * Math.PI)); g.computeVertexNormals(); put(o, g, cloth, c, x, y - drop / 2, lz + out / 2, -Math.PI / 2 + tilt);
      const f = new THREE.CircleGeometry(w / 2, low ? 4 : 7, Math.PI, Math.PI); put(o, f, cloth, c, x, y - drop - .07, lz + out + .005); put(o, new THREE.PlaneGeometry(w, .08), cloth, c, x, y - drop - .035, lz + out + .005); }
    if (low) return; for (const s of [-1, 1]) { tiny(o, new THREE.BoxGeometry(.025, .025, L), iron, [.3, .3, .3], lx + s * W / 2, y - drop / 2 - .03, lz + out / 2, tilt); tiny(o, new THREE.BoxGeometry(.022, .022, out), iron, [.3, .3, .3], lx + s * W / 2, y - drop, lz + out / 2); } tiny(o, new THREE.BoxGeometry(W, .025, .025), iron, [.3, .3, .3], lx, y - drop, lz + out);
  }
  const crateOf = (o, lx, y, lz, c, seed, w = .5, d = .36, tilt = .22) => { const Q = rng(seed), k = .8; put(o, block(w, .16, d, 1, seed % 5), boards, [k, k * .94, k * .85], lx, y + .08, lz, tilt); if (low) { put(o, new THREE.BoxGeometry(w - .06, .06, d - .06), plastic, c, lx, y + .17, lz, tilt); return; } const nx = 5, nz = 3; for (let i = 0; i < nx * nz; i++) { const u = (i % nx + .5) / nx - .5, v = (Math.floor(i / nx) + .5) / nz - .5, e = .85 + Q() * .4; tiny(o, new THREE.SphereGeometry(.052, 6, 5), plastic, c.map(q => q * e), lx + u * (w - .06) + (Q() - .5) * .02, y + .18 - v * d * Math.sin(tilt) * 1 + Q() * .015, lz + v * (d - .04)); } };

  // Desenha a frente com o vão aberto e o cômodo. lx: meio do vão; z: face da parede; y0/y1: base e topo do andar; base: chão da porta.
  function open(o, shop, { lx, z, base, seed, over }) {
    const S = KINDS[shop.kind], Q = rng(seed * 13 + 5), W = OPENING, back = z - DEPTH, dim = (c, k) => c.map(v => v * k), top = base + LINTEL, inner = (g, c, x, y, d, ry, rx = 0) => put(o, g, plastic, c, x, y, d, rx, 0, ry);
    // paredes, chão e teto de dentro, mais escuros no fundo
    const shadeIn = c => (px, py) => { const v = mix(.62, 1, smooth(base, base + 1.6, py)); return c.map(q => q * v); }; inner(new THREE.PlaneGeometry(W + .1, LINTEL, 1, 3), shadeIn(dim(S.wall, .85)), lx, base + LINTEL / 2, back + .02, 0);
    for (const s of [-1, 1]) inner(new THREE.PlaneGeometry(DEPTH, LINTEL, 1, 3), shadeIn(dim(S.wall, .72)), lx + s * (W / 2 - .012), base + LINTEL / 2, z - DEPTH / 2, -s * Math.PI / 2); put(o, block(W, .05, DEPTH + .02, 1.4), conc, [.62, .56, .5], lx, base + .015, z - DEPTH / 2); inner(new THREE.PlaneGeometry(W, DEPTH), dim(S.wall, .5), lx, top - .015, z - DEPTH / 2, 0, Math.PI / 2);
    // batente e soleira
    for (const s of [-1, 1]) put(o, block(.09, LINTEL, .18, 1.2), conc, [.82, .8, .76], lx + s * (W / 2 + .03), base + LINTEL / 2, z); put(o, block(W + .3, .12, .22, 1.2), conc, [.86, .84, .8], lx, top + .04, z + .01); put(o, block(W + .16, .07, .3, 1.2), conc, [.74, .72, .68], lx, base + .01, z + .04);
    // lâmpada do teto
    put(o, new THREE.BoxGeometry(.9, .045, .07), lit, [1.5, 1.45, 1.25], lx, top - .06, z - DEPTH * .5);
    const fw = S.fridge ? .66 : 0, side = Q() < .5 ? -1 : 1, sx = lx - side * fw / 2, SW = W - fw - .1;
    if (S.fridge) { const fx = lx + side * (W / 2 - .36); put(o, new THREE.BoxGeometry(.62, 1.86, .5), plastic, [.5, .03, .03], fx, base + .97, back + .28); pic(o, FRIDGE, .6, 1.82, fx, base + .97, back + .535, 0, [1.5, 1.5, 1.5]); }
    // prateleiras com duas fileiras de produtos, para dar profundidade
    if (S.rows[0] === 'meats') { put(o, new THREE.BoxGeometry(SW, .03, .03), plastic, [.6, .6, .6], sx, base + 2.02, back + .3); for (const d of [.16, .32]) pic(o, part(ROW.meats, d > .2 ? 0 : .3, d > .2 ? .7 : 1), SW, .8, sx, base + 1.62, back + d, 0, d > .2 ? [1.25, 1.25, 1.25] : [.7, .7, .7]); }
    else S.rows.forEach((r, i) => { const y = base + 1.68 - i * .46, a = Q() * .35; put(o, block(SW, .035, .3, 1.2, seed % 7), boards, [.8, .72, .62], sx, y, back + .17); for (const d of low ? [.27] : [.1, .27]) { const e = d > .2 ? a : .35 - a; pic(o, part(ROW[r], e, e + .62), SW - .06, .36, sx, y + .2, back + d, 0, d > .2 ? [1.15, 1.12, 1.05] : [.6, .58, .54]); } });
    // frente
    const tile = (x, y, d, w, h, t) => { put(o, new THREE.BoxGeometry(w, h, t), plastic, (px, py) => dim(S.tile, mix(.55, 1, smooth(base, base + .7, py))), x, y, d); if (!low) { for (let i = 1; i < Math.round(w / .24); i++) tiny(o, new THREE.BoxGeometry(.008, h, .004), plastic, dim(S.tile, .45), x - w / 2 + i * w / Math.round(w / .24), y, d + t / 2); for (let i = 1; i < 4; i++) tiny(o, new THREE.BoxGeometry(w, .008, .004), plastic, dim(S.tile, .45), x, y - h / 2 + i * h / 4, d + t / 2); } };
    const H = S.front === 'stand' ? .62 : S.front === 'grille' ? .85 : 1, zf = z - .16; tile(lx, base + H / 2 + .02, zf, W - .04, H, .26); if (S.front !== 'stand') put(o, block(W, .05, .42, 1.2, seed % 5), S.front === 'counter' ? wood : conc, S.front === 'counter' ? [.75, .62, .5] : [.95, .93, .9], lx, base + H + .04, zf + .03);
    if (S.front === 'grille') { const c = [.62, .6, .55], y0 = base + H + .06, h = top - y0; for (let i = 0; i <= (low ? 10 : 15); i++) tiny(o, new THREE.BoxGeometry(.018, h, .018), iron, c, lx - W / 2 + .04 + i * (W - .08) / (low ? 10 : 15), y0 + h / 2, z - .02); for (const k of [.02, .5, .98]) tiny(o, new THREE.BoxGeometry(W - .04, .03, .022), iron, c, lx, y0 + h * k, z - .02); }
    else if (S.front === 'case') { const y = base + H + .06, h = .46; pic(o, part(ROW[S.goods === 'meats' ? 'meats' : 'breads'], .1, .9), W - .24, S.goods === 'meats' ? .4 : .3, lx, y + (S.goods === 'meats' ? .22 : .16), zf - .04, 0, [1.3, 1.25, 1.15]); for (const s of [-1, 1]) for (const d of [-.16, .17]) put(o, new THREE.BoxGeometry(.03, h, .03), plastic, [.55, .55, .54], lx + s * (W / 2 - .1), y + h / 2, zf + d); put(o, new THREE.BoxGeometry(W - .17, .03, .37), plastic, [.6, .6, .59], lx, y + h, zf); if (!low) { put(o, new THREE.PlaneGeometry(W - .22, h), glassOf(), [.75, .85, .88], lx, y + h / 2, zf + .175); tiny(o, new THREE.BoxGeometry(.26, .2, .2), plastic, [.1, .1, .11], lx + side * .7, y + h + .12, zf); } }
    else if (S.front === 'counter' && !low) { for (let i = 0; i < 4; i++) { const x = lx - .8 + Q() * 1.6; tiny(o, new THREE.CylinderGeometry(.028, .034, .22, 8), plastic, Q() < .5 ? [.2, .1, .03] : [.04, .16, .06], x, base + H + .18, zf); tiny(o, new THREE.CylinderGeometry(.012, .024, .08, 7), plastic, [.2, .1, .03], x, base + H + .32, zf); } tiny(o, new THREE.BoxGeometry(.2, .14, .14), plastic, [.75, .74, .7], lx + .3, base + H + .14, zf); for (let i = 0; i < 3; i++) { const x = lx - .75 + i * .75; tiny(o, new THREE.CylinderGeometry(.15, .15, .05, 14), plastic, [.4, .05, .04], x, base + .72, z + .3); tiny(o, new THREE.CylinderGeometry(.02, .02, .7, 6), iron, [.5, .5, .5], x, base + .36, z + .3); tiny(o, new THREE.CylinderGeometry(.15, .17, .03, 12), iron, [.3, .3, .3], x, base + .03, z + .3); } }
    if (S.fruit) for (let i = 0; i < 4; i++) { const x = lx - W / 2 + .3 + i * (W - .6) / 3; if (S.fruit === 2) { crateOf(o, x, base + .64, z - .12, FRUIT[(i + seed) % 6], seed + i, .52, .42, .3); crateOf(o, x, base + .14, z + .2, FRUIT[(i + seed + 3) % 6], seed + i + 9, .52, .34, .3); } else if (i % 3 === 0) crateOf(o, x + (i ? .2 : -.2), base + .06, z + .24, FRUIT[(i + seed) % 6], seed + i, .54, .36, .16); }
    // cartazes colados na parede ao lado, toldo e letreiro
    S.posters.forEach((p, i) => { const s = i ? -1 : 1, x = lx + s * (W / 2 + .42); if (Math.abs(x) > shop.L / 2 - .34 || shop.taken?.some(t => Math.abs(t - x) < 1.35)) return; put(o, new THREE.BoxGeometry(.6, .31, .02), plastic, [.5, .48, .42], x, base + 1.55, z + .012); pic(o, POSTER(p), .58, .29, x, base + 1.55, z + .026); });
    awning(o, W + .35, lx, top + .42, z, S.awning); sign(o, S.sign, 2.5, lx, over ? top + .78 : top + .8, z);
  }
  // Loja fechada: porta de enrolar com lâminas, trilhos e caixa em cima.
  function shut(o, shop, { lx, z, base }) {
    const W = OPENING, c = [[.42, .43, .42], [.1, .24, .36], [.36, .1, .07]][shop.kind % 3], n = low ? 12 : 26, h = LINTEL / n; for (let i = 0; i < n; i++) put(o, new THREE.BoxGeometry(W - .1, h * .74, .05), plastic, c.map(v => v * (i % 2 ? .95 : 1.05) * mix(.7, 1, i / n)), lx, base + (i + .5) * h, z + .03, -.24); put(o, new THREE.BoxGeometry(W, LINTEL, .02), plastic, c.map(v => v * .4), lx, base + LINTEL / 2, z + .012);
    for (const s of [-1, 1]) put(o, new THREE.BoxGeometry(.08, LINTEL, .12), iron, [.3, .3, .3], lx + s * W / 2, base + LINTEL / 2, z + .06); put(o, block(W + .16, .3, .3, 1.4), iron, c.map(v => v * .8), lx, base + LINTEL + .12, z + .14); put(o, new THREE.BoxGeometry(W - .1, .07, .08), iron, [.2, .2, .2], lx, base + .05, z + .05); tiny(o, new THREE.BoxGeometry(.09, .1, .05), iron, [.5, .42, .2], lx, base + .1, z + .1); sign(o, KINDS[shop.kind].sign, 2.4, lx, base + LINTEL + .62, z);
  }
  let clear = null; const glassOf = () => clear ||= K.M.clear ||= new THREE.MeshPhongMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: .16, shininess: 90, specular: 0xffffff, depthWrite: false });
  // Sorteia um comércio diferente dos que estão por perto.
  const placed = [], pick = (x, z, Q) => { const near = new Set(placed.filter(p => Math.hypot(p.x - x, p.z - z) < 38).map(p => p.kind)), free = KINDS.map((_, i) => i).filter(i => !near.has(i)), from = free.length ? free : KINDS.map((_, i) => i), kind = from[Math.floor(Q() * from.length)]; placed.push({ x, z, kind }); return kind; };
  return { open, shut, sign, pick };
}
