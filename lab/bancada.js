// Bancada gráfica: monta a partida de verdade (mesmos arquivos do jogo, sem servidor) e mede o aparelho.
// Não entra na página publicada. O jogo não é alterado: aqui só se finge a sala, a rede e os adversários.
const $ = id => document.getElementById(id), real = (() => { try { const s = window.localStorage; s.getItem('x'); return s; } catch (e) { return null; } })();
const mem = new Map(); Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) } }); // a escolha de qualidade daqui nunca encosta na do jogo
const W = 844, H = 390; for (const [k, v] of [['innerWidth', W], ['innerHeight', H]]) Object.defineProperty(window, k, { configurable: true, get: () => v }); // todo aparelho desenha a mesma tela
const wide = document.documentElement.clientWidth; window.createImageBitmap = undefined; // dentro da página isolada as imagens dos modelos só abrem pelo caminho comum
window.NHG = { sfx: () => null };

const NAMES = { vale: 'Vale Verde', morro: 'Morro do Sol', industrial: 'Área Industrial', low: 'Baixa', medium: 'Média', high: 'Alta' };
const SPOT = { vale: [26, 24], morro: [22, 24], industrial: [24, 22] };
const WKEYS = ['pistol', 'rifle', 'sniper', 'mpistol', 'smg', 'carbine'], CHARS = ['luna', 'raven', 'atlas', 'maya', 'kaio'];
const me = { id: 'eu', name: 'Eu', color: '#4fd1ff', char: 'luna', alive: true }, foes = Array.from({ length: 10 }, (_, i) => ({ id: 'n' + i, name: 'Alvo ' + (i + 1), color: '#ff5a5a', char: CHARS[i % 5], alive: true }));
let wp = 'rifle', aiming = false, F = null, MAPS = null, tour = null, crowd = true, lens = true, key = '';
const room = { map: 'honra', mode: 'ffa', players: [me, ...foes] }, no = () => {};
const link = { delay: 60, lite: 0, canRun: true, canNade: true, canHeal: false, slow: no, pace: no, tag: () => true, input: no, push: no, fire: no, nade: no, jump: no, lost: no, frame(dt, cam) { F.link.frame(dt, cam); } };
const ctx = { me, link, room: () => room, solo: false, pub: no, isFoe: id => id !== me.id, isAlive: () => true, zoom: () => 1, aiming: () => aiming, wp: () => wp, sensitivity: () => 1, setFiring: no, setAim: no, sound: no, groan: no, touchLoot: no, botHit: no };

// Na cópia publicada as texturas dos mapas vão juntas, num arquivo por qualidade (lab/publicar.py); direto do repositório são lidas uma a uma.
const packs = {}, urls = new Map(), src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(v) { src.set.call(this, urls.get(String(v).replace(/^.*(?=assets\/honor\/)/, '')) || v); } });
const unpack = async (name, type) => { const r = await fetch('lab/' + name + '.json').catch(() => null); if (!r?.ok) return; const d = await r.json(); for (const k in d) { const b = atob(d[k]), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); urls.set(k, URL.createObjectURL(new Blob([u], { type }))); } };
const pack = dir => packs[dir] ||= unpack('tex-' + dir, 'image/webp');
// Modelos e efeitos também vão em pacotes: a página isolada não entrega arquivos .glb, .efk e .wasm soltos.
const local = u => urls.get(String(u?.url || u).split('?')[0].replace(/^.*?(?=(models|assets\/(fx|vendor))\/)/, '')), get = window.fetch, open0 = XMLHttpRequest.prototype.open;
window.fetch = (u, o) => { const b = local(u); return b ? get.call(window, b) : get.call(window, u, o); };
XMLHttpRequest.prototype.open = function (m, u, ...r) { return open0.call(this, m, local(u) || u, ...r); };

export async function boot(say) {
  if (MAPS) return; say('Baixando modelos'); await Promise.all([unpack('modelos', 'model/gltf-binary'), unpack('pessoas', 'model/gltf-binary'), unpack('efeitos', 'application/wasm')]); await import('../vm3d.js?v=16'); await VM3.start($('vm3'), k => say('Carregando armas: ' + Math.round(k * 100) + '%')); await import('../arena.js?v=28'); F = await import('../honor-play.js?v=4'); MAPS = (await import('../maps.js?v=14')).MAPS;
  $('vm3').addEventListener('webglcontextlost', () => { window.LAB.lost = true; });
}
export async function open(map, tier, say) {
  if (window.ARENA?.on) ARENA.stop(); mem.set('nh_gfx', tier); key = map; say('Baixando texturas da qualidade ' + NAMES[tier]); await pack({ low: 'l', medium: 'm', high: 'h' }[tier]);
  await F.prepare(MAPS, k => say('Carregando ' + NAMES[map] + ', qualidade ' + NAMES[tier] + ': ' + Math.round(k * 100) + '%'), map);
  F.setClock(0); const now = performance.now(); F.setField({ at: now - 600000 * .42, ms: 600000 * 50, d0: 330, d1: 26 }); // barreira aberta e parada, sempre no mesmo ponto
  await ARENA.start(ctx); VM3.setWeapon(wp); const [x, z] = SPOT[map]; ARENA.place(x, floor(x, z), z, Math.atan2(x, z)); moveFoes(performance.now()); setLens(); return ARENA;
}
const floor = (x, z) => ARENA.world.terrain.at(x, z);
// Dez adversários dando voltas em frente ao jogador, dois deles com o rifle de luneta.
function moveFoes(now) {
  const [cx, cz] = SPOT[key], a = Math.atan2(-cx, -cz);
  foes.forEach((f, i) => { const d = 7 + i * 3.2, b = a + ((i * .618) % 1 - .5) * .9, r = 1.6, w = now / 1000 * (i % 2 ? .9 : -.9) + i, x = cx + Math.sin(b) * d + Math.cos(w) * r, z = cz + Math.cos(b) * d + Math.sin(w) * r; if (crowd) ARENA.onNet({ t: 's', i: f.id, p: [x, z], y: Math.atan2(-(cx - x), -(cz - z)), q: 0, w: i % 6, v: floor(x, z), s: i === 4 ? 1 : 0 }); else ARENA.onNet({ t: 's', i: f.id, gone: true }); });
}
function setLens() { // lens = false: a lente do rifle vira vidro comum e o cenário não é desenhado de novo por causa dela
  const seen = new Set(); for (const P of ARENA._debug.peers.values()) P.A.root.traverse(o => { for (const m of [o.material].flat()) if (m && (m.transmission > 0 || m.userData.lens)) seen.add(m); });
  for (const m of seen) { m.userData.lens ??= m.transmission; m.transmission = lens ? m.userData.lens : 0; m.transparent = !lens; m.opacity = lens ? 1 : .35; m.needsUpdate = true; }
}
let lastNet = 0, lastShot = 0, lastNade = 0;
function drive(now) { // o passeio é igual em todos os aparelhos: depende só do tempo
  requestAnimationFrame(drive); if (!window.ARENA?.on) return; if (now - lastNet > 50) { lastNet = now; moveFoes(now); setLens(); }
  if (!tour) return; const t = (now - tour.at) / 1000, [cx, cz] = SPOT[key], x = cx + Math.sin(t * .5) * 2.4, z = cz + Math.cos(t * .4) * 2.4; ARENA.place(x, floor(x, z), z, Math.atan2(cx, cz) + Math.sin(t * .8) * .9);
  if (now - lastShot > 130 && t % 3 < 1.6) { lastShot = now; VM3.fire(); ARENA.fire(wp, false, {}); }
  if (now - lastNade > 4000) { lastNade = now; const a = Math.atan2(-cx, -cz), nx = cx + Math.sin(a) * 9, nz = cz + Math.cos(a) * 9; ARENA.onNet({ t: 'n', i: 'n1', o: [nx, floor(nx, nz) + 1, nz], v: [0, 1, 0], f: 400 }); }
  VM3.sync({ wp, aiming: false, hidden: false }); VM3.setZoom(1);
}
requestAnimationFrame(drive);

const raf = window.requestAnimationFrame.bind(window); let busy = null;
window.requestAnimationFrame = f => raf(t => { const a = performance.now(); f(t); if (busy) { if (busy.t !== t) { busy.t = t; busy.list.push(0); } busy.list[busy.list.length - 1] += performance.now() - a; } });
const wait = ms => new Promise(r => setTimeout(r, ms)), pick = (a, k) => a[Math.min(a.length - 1, Math.floor(a.length * k))];
export async function measure(seconds = 10, settle = 2500) {
  const R = VM3.renderer, keep = R.setPixelRatio, ratio = R.getPixelRatio(); R.setPixelRatio = no; // nitidez travada: sem isso cada aparelho mediria uma imagem diferente
  tour = { at: performance.now() }; lastNade = tour.at; await wait(settle); const gaps = [], calls = [], tris = []; let last = 0, run = true; busy = { t: 0, list: [] };
  const draw = R.render, sum = { c: 0, t: 0 }; R.render = function (...a) { draw.apply(R, a); sum.c += R.info.render.calls; sum.t += R.info.render.triangles; };
  const tick = t => { if (!run) return; if (last) { gaps.push(t - last); calls.push(sum.c); tris.push(sum.t); } sum.c = sum.t = 0; last = t; raf(tick); }; raf(tick);
  await wait(seconds * 1000); run = false; const cpu = busy.list.slice(1).sort((a, b) => a - b); busy = null; R.render = draw; R.setPixelRatio = keep; tour = null;
  gaps.sort((a, b) => a - b); calls.sort((a, b) => a - b); tris.sort((a, b) => a - b); const total = gaps.reduce((a, b) => a + b, 0), n = gaps.length || 1;
  return { fps: +(n * 1000 / total).toFixed(1), low: +(1000 / pick(gaps, .99)).toFixed(1), slow: +(gaps.filter(g => g > 34).length / n * 100).toFixed(1), cpu: +pick(cpu, .5).toFixed(1), cpu95: +pick(cpu, .95).toFixed(1), calls: pick(calls, .5), tris: Math.round(pick(tris, .5) / 1000), ratio, frames: n };
}
export function device() { const g = VM3.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return { ua: navigator.userAgent, gpu: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '', dpr: devicePixelRatio, cores: navigator.hardwareConcurrency || 0, mem: navigator.deviceMemory || 0, wide }; }
export const store = { get() { try { return JSON.parse(real.getItem('nh_bancada') || 'null'); } catch (e) { return null; } }, set(v) { try { real.setItem('nh_bancada', JSON.stringify(v)); } catch (e) {} } };
window.LAB = { boot, open, measure, device, store, NAMES, lost: false, set wp(v) { wp = v; VM3.setWeapon(v); }, set crowd(v) { crowd = v; }, get lens() { return lens; }, set lens(v) { lens = v; if (window.ARENA?.on) setLens(); }, moveFoes, setTour(v) { tour = v; } };
