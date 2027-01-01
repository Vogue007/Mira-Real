// NeewHonor City: passeio individual pela cidade. Carregado só no toque do botão do lobby e desmontado por inteiro na saída.
// Não usa carteira, partida nem dados de outros jogadores. As portas que levam a partes do jogo chamam o que já existe (opções em `acoes`).
import * as THREE from 'three';
import { criaCena } from './scene.js?v=1';
import { criaMundo } from './mundo.js?v=1';
import { createPeople } from '../club/people.js?v=2';
import { DANCAS } from '../estilo/catalogo.js?v=1';
import { PROVA, LUGARES, LUGAR, GENTE, INICIO, VISTAS, COSTA, ANDAR, CORRER } from './layout.js?v=1';

const svg = d => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = { danca: '<circle cx="13" cy="4" r="2"/><path d="M4 7l5 2 4-1 3 4 4-2M12 8.500l-1.500 5.500 4 2.500-.5 5M10.500 14 6 20.500"/>', ajuste: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100"/>', sair: '<path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8"/><path d="M10 12h11M17.5 8l4 4-4 4"/>', mapa: '<path d="M9 4 3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500z"/><path d="M9 4v13.500M15 6.500V20"/>' };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const btn = (txt, fn, cls) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', fn); return b; };
const guarda = { le(k, d) { try { return JSON.parse(localStorage.getItem('nh_city_' + k)) ?? d; } catch { return d; } }, poe(k, v) { try { localStorage.setItem('nh_city_' + k, JSON.stringify(v)); } catch {} } };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), vira = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), suave = t => t * t * (3 - 2 * t), rad = Math.PI / 180;
let aberta = null;

// quem passeia: 'eu' (personagem da pessoa) ou o operador escolhido no jogo
export function openCity(opts = {}) { return aberta || (aberta = monta(opts)); }

function monta({ char = 'atlas', acoes = {}, em = null, onClose = () => {} } = {}) {
  const operador = char === 'eu' ? 'atlas' : char; if (guarda.le('quem', '') === 'eu') char = 'eu';
  const box = el('div'); box.id = 'cidade'; box.style.cssText = 'position:fixed;inset:0'; /* a tela 3D é medida por esta caixa: ela não pode depender do css já ter chegado */ box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'NeewHonor City'); document.body.append(box);
  const css = document.querySelector('link[data-cidade]') || Object.assign(document.head.appendChild(document.createElement('link')), { rel: 'stylesheet', href: new URL('./city.css?v=1', import.meta.url).href }); css.dataset.cidade = '1';
  const offs = [], on = (t, e, f, o) => { t.addEventListener(e, f, o); offs.push(() => t.removeEventListener(e, f, o)); };
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
  let renderer = null, cena = null, mundo = null, gente = null, raf = 0, fim = false, low = false, pausa = false, som = null, passeio = [], bancos = [], frame = 0, geracao = 0, fixa = null, voo = null, nomeLugar = '';
  const eu = { x: INICIO.x, z: INICIO.z, y: 0, yaw: INICIO.yaw, v: 0, corpo: null, assento: null, danca: '' }, vista = { yaw: INICIO.yaw, pitch: .1, dist: 3.1 }, keys = new Set(), joy = { x: 0, y: 0 };
  const conf = { q: new URLSearchParams(location.search).get('qualidade') || guarda.le('qualidade', 'auto'), sens: guarda.le('sens', 1), som: guarda.le('som', .5) };

  // ---------- entrada ----------
  const porta = el('div', 'cheia'), pb = el('div', 'caixa'); porta.append(pb); box.append(porta);
  const titulo = (t, p) => { pb.replaceChildren(); const im = el('img', 'em'); im.src = new URL('../club/assets/emblema.webp', import.meta.url).href; im.alt = ''; pb.append(im, el('h2', '', t), el('p', '', p)); };
  async function entra(lugar) {
    const g = ++geracao; porta.hidden = false; titulo('NeewHonor City', 'Abrindo a cidade…'); const barra = el('div', 'carga'), f = el('i'); barra.append(f); pb.append(barra); const passo = v => { f.style.width = Math.round(4 + clamp(v, 0, 1) * 96) + '%'; };
    try { await constroi(passo, g); } catch (e) { if (fim || g !== geracao) return; console.error('cidade', e); desmonta(); titulo('NeewHonor City', 'Não foi possível abrir a cidade neste aparelho. Confira a internet ou use a qualidade leve.'); const l = el('div', 'linha'); l.append(btn('Voltar ao lobby', fecha), btn('Tentar na qualidade leve', () => { conf.q = 'leve'; entra(lugar); }, 'ouro')); pb.append(l); return; }
    if (fim || g !== geracao) return; if (lugar) vai(lugar); else if (!parado) voo = { t: 0 }; calma = 4000; lento = folga = med.n = med.t = 0; /* a lentidão da entrada não conta para baixar a nitidez */ porta.hidden = true; hud(); ultimo = performance.now(); if (!raf) raf = requestAnimationFrame(laco); (renderer.domElement).focus?.({ preventScroll: true });
  }
  async function constroi(passo, g) {
    const fraco = touch && ((navigator.deviceMemory || 8) < 8 || (navigator.hardwareConcurrency || 8) <= 4); low = conf.q === 'leve' || (conf.q === 'auto' && fraco);
    const R = renderer = new THREE.WebGLRenderer({ antialias: !low || !touch, powerPreference: 'high-performance' }); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.7; maxR = Math.min(devicePixelRatio || 1, low ? 1.15 : conf.q === 'alto' ? 2 : touch ? 1.5 : 2); ratio = maxR; alvo = low ? 30 : 60;
    R.domElement.tabIndex = -1; R.domElement.setAttribute('aria-label', 'NeewHonor City em 3D'); box.prepend(R.domElement); R.domElement.addEventListener('webglcontextlost', e => { if (fim || renderer !== R) return; e.preventDefault(); const p = { x: eu.x, z: eu.z, yaw: eu.yaw }; desmonta(); titulo('NeewHonor City', 'O aparelho fechou a parte gráfica.'); pb.append(btn('Abrir na qualidade leve', () => { conf.q = 'leve'; entra(p); }, 'ouro')); porta.hidden = false; }); tamanho();
    const valido = x => { if (fim || g !== geracao || renderer !== R) { x?.dispose?.(); throw Error('cancelado'); } return x; };
    cena = valido(await criaCena({ renderer: R, low, onStep: v => passo(v * .72) })); mundo = criaMundo(cena.info);
    gente = valido(await createPeople({ scene: cena.scene, glow: cena.glow, low, base: new URL('../', import.meta.url).href, mais: ['city/assets/andar.bin', 'estilo/assets/dancas.bin'], dancas: Object.values(DANCAS).filter(d => !d.gratis).map(d => d.clip) })); passo(.76);
    await vesteEu(); valido(); passo(.85); assentos(); await figurantes(); valido(); passo(.95); poe(0); pinta(0); await R.compileAsync(cena.scene, cam); valido(); passo(1);
  }
  // char 'eu' = o personagem da própria pessoa (corpo, roupas, cabelo e tatuagens dela); os outros são os operadores do jogo
  let conta = null; const contaDe = async () => conta ||= await (await import('../estilo/conta.js?v=1')).abreConta(), pedestre = async quem => (await import('../estilo/pedestre.js?v=1')).criarPedestre({ eu: quem, scene: cena.scene, glow: cena.glow, leve: low });
  async function vesteEu() {
    let novo; const c0 = cena; if (char === 'eu') try { novo = await pedestre((await contaDe()).eu); } catch (e) { console.warn('personagem', e); char = operador; aviso('Não consegui montar o seu personagem agora. Usei um operador do jogo.'); }
    if (c0 !== cena || fim) { novo?.remove(); throw Error('cancelado'); } if (!novo) { const src = await gente.operator(char, true); if (c0 !== cena || fim) throw Error('cancelado'); novo = gente.body(src); }
    eu.corpo?.remove(); eu.corpo = novo; eu.danca = ''; eu.corpo.play('idle'); eu.corpo.root.position.set(eu.x, eu.y, eu.z); eu.corpo.root.rotation.y = eu.yaw; eu.corpo.tick(.01); }
  function assentos() { bancos = cena.info.props.filter(p => p[0] === 'banco' || p[0] === 'cadeira').map(([t, x, y, z, yaw], i) => ({ t, x: x + Math.sin(yaw * rad) * .04, y, z: z + Math.cos(yaw * rad) * .04, yaw: yaw * rad + Math.PI, livre: true, frente: [x + Math.sin(yaw * rad) * .75, z + Math.cos(yaw * rad) * .75] })); }

  // ---------- figurantes ----------
  async function figurantes() {
    const mesas = cena.info.props.filter(p => p[0] === 'mesa'), bs = cena.info.props.filter(p => p[0] === 'banco'); passeio = []; const sexo = m => m.split('/').pop()[0] === 'f' ? 'f' : 'm', lista_ = d => d.clipes || ['walk_' + sexo(d.m), 'idle_' + sexo(d.m)], todos = {}; for (const d of GENTE) for (const c of lista_(d)) (todos[d.m] ||= new Set()).add(c); // o mesmo modelo pode aparecer andando e sentado
    await Promise.all(GENTE.filter(d => !low || d.core).map(async (d, i) => {
      const clipes = lista_(d), corpo = gente.body(await gente.extra(d.m, [...todos[d.m]])), p = { d, corpo, clipes: clipes.map(c => c.replace(/_[mf]$/, '')), troca: 8 + Math.random() * 10, x: 0, z: 0, y: 0, yaw: 0, v: 0, r: .32, i }, poeNo = a => { a.livre = false; p.x = a.x; p.z = a.z; p.y = a.y; p.yaw = a.yaw; p.lift = .46 - gente.seatRef; p.r = .01; };
      if (d.rota) { p.n = i % d.rota.length; [p.x, p.z] = d.rota[p.n]; p.vel = 1.02 + (i % 4) * .09; p.trilha = []; p.espera = Math.random() * 2; }
      else if (d.mesa) { const m = mesas[d.mesa[0] % mesas.length], c = bancos.filter(b => b.t === 'cadeira' && b.livre).sort((a, b) => Math.hypot(a.x - m[1], a.z - m[3]) - Math.hypot(b.x - m[1], b.z - m[3])); poeNo(c[0]); }
      else if (d.banco != null) { const b = bs[d.banco % bs.length]; poeNo(bancos.find(a => a.t === 'banco' && Math.hypot(a.x - b[1], a.z - b[3]) < .2)); }
      else { const [l, x, z, y, yaw] = d.em, L = LUGAR[l], [a, b] = L ? L.mundo([x, z]) : [x, z]; p.x = a; p.z = b; p.y = y; p.yaw = L ? (L.p[2] + yaw) * rad + Math.PI : yaw; if (d.senta) p.lift = d.senta - gente.seatRef; }
      p.lift != null && (corpo.lift = p.lift, corpo.holder.position.y = p.lift); corpo.root.position.set(p.x, p.y, p.z); corpo.root.rotation.y = p.yaw; corpo.play(d.rota ? 'idle' : p.clipes[0]); corpo.tick(Math.random() * 5); passeio.push(p);
    }));
  }
  function moveFigurante(p, dt) {
    const c = p.corpo, dx0 = p.x - eu.x, dz0 = p.z - eu.z, longe = Math.hypot(dx0, dz0), some = p.d.perto ? longe > 22 : longe > (low ? 42 : 62); c.root.visible = !some; if (some && !p.d.rota) return;
    if (p.d.rota) { if (p.espera > 0) { p.espera -= dt; p.v = 0; } else { if (!p.trilha.length) { p.n = (p.n + 1) % p.d.rota.length; p.trilha = (mundo.caminho([p.x, p.z], p.d.rota[p.n]) || [[p.x, p.z]]).slice(1); if (!p.trilha.length) p.espera = 1; }
        const q = p.trilha[0]; if (q) { const a = q[0] - p.x, b = q[1] - p.z, L = Math.hypot(a, b); if (L < .25) { p.trilha.shift(); if (!p.trilha.length) p.espera = 2 + Math.random() * 5; } else { const ux = a / L, uz = b / L, frente = (o, k) => { const ox = o.x - p.x, oz = o.z - p.z, d = Math.hypot(ox, oz); return d < k && (ox * ux + oz * uz) > d * .55; }, barra = frente(eu, 1.15) || passeio.some(o => o !== p && frente(o, .85) && o.i < p.i); p.preso = barra ? (p.preso || 0) + dt : 0; const v = barra && p.preso < 3 ? 0 : p.vel; p.v += (v - p.v) * Math.min(1, dt * 5); const lado = p.preso >= 3 ? .8 : 0, mx = (ux + uz * lado) * p.v * dt, mz = (uz - ux * lado) * p.v * dt, [x, z, h] = mundo.anda(p.x, p.z, p.y, mx, mz); p.x = x; p.z = z; p.y = h; if (p.v > .1) p.yaw += vira(p.yaw, Math.atan2(-ux, -uz)) * Math.min(1, dt * 5); } } }
      c.root.position.set(p.x, c.root.position.y + (p.y - c.root.position.y) * Math.min(1, dt * 10), p.z); c.root.rotation.y = p.yaw; if (some) return; if (p.v > .25) { c.play('walk', .3); c.speed('walk', p.v); } else c.play('idle', .35); }
    else if (p.clipes.length > 1 && (p.troca -= dt) < 0) { p.troca = 9 + Math.random() * 9; c.play(p.clipes[c.anim === p.clipes[0] ? 1 : 0], .7); }
    p.acum = (p.acum || 0) + dt; const cada = longe < 12 ? 1 : longe < 28 ? 2 : 4; if ((frame + p.i) % (low ? cada * 2 : cada) === 0) { c.tick(p.acum); p.acum = 0; }
  }

  // ---------- andar ----------
  const dentroDe = (x, z, folga = 0) => LUGARES.find(l => { if (!l.dentro) return false; const [a, b] = l.local(x, z), d = l.dentro; return a > d[0] - folga && a < d[1] + folga && b > d[2] - folga && b < d[3] + folga && Math.abs(eu.y - d[4]) < 1; });
  function anda(dt) {
    let x = joy.x, y = joy.y; const k = c => keys.has(c); x += (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0); y += (k('KeyS') || k('ArrowDown') ? 1 : 0) - (k('KeyW') || k('ArrowUp') ? 1 : 0);
    const L = Math.hypot(x, y), corre = k('ShiftLeft') || k('ShiftRight') || (joy.x || joy.y) && Math.hypot(joy.x, joy.y) > .94; if (L > .14 && folha) fechaFolha();
    if (L > .14) { if (eu.assento) levanta(); eu.danca = ''; if (eu.corpo.busy && !eu.corpo.upper) eu.corpo.stop(); const s = (corre ? CORRER : ANDAR) * Math.min(1, Math.max(.5, L)), c = Math.cos(vista.yaw), n = Math.sin(vista.yaw), dx = (x * c + y * n) / L, dz = (-x * n + y * c) / L; eu.alvo = (eu.alvo || 0) + (s - (eu.alvo || 0)) * Math.min(1, dt * 7); const e = eu.alvo * dt, perto = passeio.filter(p => p.r > .1 && Math.abs(p.x - eu.x) < 2 && Math.abs(p.z - eu.z) < 2), [a, b, h] = mundo.anda(eu.x, eu.z, eu.y, dx * e, dz * e, perto), real = Math.hypot(a - eu.x, b - eu.z) / Math.max(dt, .001); eu.x = a; eu.z = b; eu.y = h; eu.yaw += vira(eu.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 10); eu.v += (Math.min(s, real) - eu.v) * Math.min(1, dt * 10); }
    else { eu.alvo = 0; eu.v *= Math.max(0, 1 - dt * 10); }
    const r = eu.corpo.root, m = eu.assento ? Math.min(1, dt * 7) : Math.min(1, dt * 24); r.position.x += (eu.x - r.position.x) * m; r.position.z += (eu.z - r.position.z) * m; r.position.y += (eu.y - r.position.y) * Math.min(1, dt * 12); r.rotation.y += vira(r.rotation.y, eu.yaw) * Math.min(1, dt * 14);
    const b = eu.corpo; if (eu.assento) b.play(b.sex === 'f' ? 'sit2' : 'sit', .45); else if (eu.v > .25) { const q = eu.v > 2.5 ? 'run' : 'walk'; b.play(q, .22); b.speed(q, eu.v); } else if (eu.danca) b.play(eu.danca, .45); else b.play('idle', .3); b.tick(dt);
    if (rota && Math.hypot(rota.fim[0] - eu.x, rota.fim[1] - eu.z) < 1.8) { aviso('Você chegou: ' + rota.nome); limpaRota(); } else if (rota && (rota.t += dt) > 1.5) { rota.t = 0; tracaRota(rota.id); }
  }
  function senta(a) { eu.assento = a; a.livre = false; eu.antes = [eu.x, eu.z]; eu.x = a.x; eu.z = a.z; eu.y = a.y; eu.yaw = a.yaw; eu.v = 0; eu.danca = ''; eu.corpo.lift = .46 - gente.seatRef; }
  function levanta() { const a = eu.assento; if (!a) return; a.livre = true; eu.assento = null; eu.corpo.lift = 0; const [x, z] = mundo.empurra(...a.frente, a.y); [eu.x, eu.z] = mundo.livre(x, z) || !eu.antes ? [x, z] : eu.antes; eu.y = mundo.chao(eu.x, eu.z, a.y + .2) ?? 0; }
  function vai(l) { // lugar = id ou { x, z, yaw }
    const o = typeof l === 'string' ? LUGAR[l] && { x: LUGAR[l].volta[0], z: LUGAR[l].volta[1], yaw: LUGAR[l].volta[2] } : l; if (!o) return; levanta(); voo = null; eu.danca = ''; [eu.x, eu.z] = mundo.empurra(o.x, o.z, o.y || 0); eu.y = mundo.chao(eu.x, eu.z, (o.y || 0) + .2) ?? 0; eu.yaw = vista.yaw = o.yaw || 0; vista.pitch = .1; eu.v = 0; if (eu.corpo) { eu.corpo.root.position.set(eu.x, eu.y, eu.z); eu.corpo.root.rotation.y = eu.yaw; } alcance = .6; }

  // ---------- barbearia, tatuagem e dança: a prova acontece dentro da loja ----------
  let prova = null, abrindo = false;
  function cssDeProva() { const css = document.querySelector('link[data-estudio]') || Object.assign(document.head.appendChild(document.createElement('link')), { rel: 'stylesheet', href: new URL('../estilo/estudio.css?v=1', import.meta.url).href }); css.dataset.estudio = '1'; }
  async function provar(tipo) {
    if (prova || abrindo) return; abrindo = true; fechaFolha(); levanta(); aviso('Preparando a prova…', 20000); let painel_, c; const era = char, visto = () => JSON.stringify([c.eu.look, c.eu.body, c.eu.skin]);
    try {
      cssDeProva();
      [painel_, c] = await Promise.all([import('../estilo/estudio.js?v=1'), contaDe()]); await c.recarrega().catch(() => {}); if (fim || !cena) return; if (char !== 'eu' || !eu.corpo.visual) { char = 'eu'; await vesteEu(); } else await eu.corpo.visual(c.eu.look); if (char !== 'eu') throw Error('personagem');
    } catch (e) { if (fim || !cena) return; console.warn('estúdio', e); aviso('Não consegui abrir agora. Verifique a internet.'); return; } finally { abrindo = false; }
    nota.hidden = true; const P = PROVA[tipo], L = LUGAR[tipo], [x, z] = L.mundo(P.em), antes = [eu.x, eu.z, eu.y, eu.yaw], v0 = visto(); eu.x = x; eu.z = z; eu.y = P.y; eu.v = 0; eu.danca = ''; eu.corpo.play('idle', 0); eu.yaw = (L.p[2] + P.yaw) * rad + Math.PI; eu.corpo.root.position.set(x, P.y, z); eu.corpo.root.rotation.y = eu.yaw;
    const D = prova = { P, giro: 0, alvo: 0, zoom: 1, f: { osso: 'Head', y: 0, dist: 1.3, yaw: 0 }, mira: null, dist: 1.3, prof: null };
    if (tipo === 'dance') { const s = c.eu.body === 'm' ? 'f' : 'm'; pedestre({ body: s, skin: 3, look: s === 'f' ? { hair: 'corte_rabo', hairColor: 'preto' } : { hair: 'corte_degrade', hairColor: 'preto', beard: 'barba_baixa' }, veste: roupaDoInstrutor(c, s) }).then(b => { if (prova !== D) return b.remove(); const [a, d] = L.mundo([P.em[0] + P.instrutor[0], P.em[1] + P.instrutor[1]]); b.root.position.set(a, P.y, d); b.root.rotation.y = eu.yaw; D.prof = b; const k = eu.danca || 'idle'; b.play(k, 0); b.poe(k, eu.corpo.tempo(k)); }).catch(e => console.warn('instrutor', e)); }
    D.est = painel_.abreEstudio({ tipo, conta: c, corpo: eu.corpo, palco: { aviso, foco(f) { D.f = f; D.alvo = f.lado ? deFrente(D, f) : f.yaw; }, dancar(k) { eu.danca = k || ''; for (const b of [eu.corpo, D.prof]) { b?.play(k || 'idle', .35); if (k) b?.poe(k, 0); } batida(!!k); } },
      onFim() { batida(false); D.prof?.remove(); prova = null; luzNormal(); cam.clearViewOffset(); ui.classList.remove('provando'); [eu.x, eu.z, eu.y, eu.yaw] = antes; eu.danca = ''; eu.corpo?.root.position.set(eu.x, eu.y, eu.z); chave = ''; tamanho(); if (era === 'eu') return; if (visto() === v0) { char = era; vesteEu().catch(() => {}); } else { guarda.poe('quem', 'eu'); aviso('Agora você anda com o seu personagem. Para voltar ao operador, abra Ajustes.', 5200); } } });
    ui.classList.add('provando'); ui.append(D.est.box); chave = ''; acao.replaceChildren();
  }
  const roupaDoInstrutor = (c, s) => { const r = {}, l = c.loja?.looks?.[1] || c.loja?.looks?.[0]; for (const k of l?.items || []) { const p = c.loja.products.find(x => x.code === k); if (p?.models[s]) r[p.slot] = new URL('../loja/' + p.models[s], import.meta.url).href; } return r; };
  // quanto girar a pessoa para o lado tatuado olhar para a câmera, com o braço na pose em que ele está agora
  function deFrente(D, f) { const o = eu.corpo.corpo.ossos, p = o[f.osso], q = p.getWorldQuaternion(new THREE.Quaternion()), eixo = o[f.ate].position.clone().normalize(), v = new THREE.Vector3(...f.lado).applyAxisAngle(eixo, f.volta).applyQuaternion(q); return D.giro + vira(Math.atan2(v.x, v.z), Math.atan2(-Math.sin(eu.yaw), -Math.cos(eu.yaw))); }
  function enquadra(dt) { // a câmera fica de frente e quem gira é a pessoa; o painel não cobre o personagem
    const D = prova, f = D.f, b = eu.corpo.corpo?.ossos || {}, t = new THREE.Vector3(), k = Math.min(1, dt * 7); D.giro += vira(D.giro, D.alvo) * k; eu.corpo.root.rotation.y = eu.yaw + D.giro; eu.corpo.root.visible = true; eu.corpo.root.updateMatrixWorld(true);
    if (f.osso) { b[f.osso].getWorldPosition(t); if (f.ate) t.lerp(b[f.ate].getWorldPosition(new THREE.Vector3()), f.f); } else { t.set(eu.x, eu.y, eu.z); if (D.prof) t.lerp(D.prof.root.position, .5); } t.y += f.y; if (D.mira) D.mira.lerp(t, k); else D.mira = t;
    const r = D.est?.box.getBoundingClientRect(), pe = larg < alt, w = pe || !r ? larg : r.left, h = pe && r ? r.top : alt, quer = f.dist / D.zoom * Math.max(1, (f.osso ? .9 : 1) / (w / h)); D.dist += (quer - D.dist) * k; const fx = -Math.sin(eu.yaw), fz = -Math.cos(eu.yaw);
    cam.position.set(D.mira.x + fx * D.dist, D.mira.y + D.dist * .05, D.mira.z + fz * D.dist); cam.lookAt(D.mira); cam.fov = 34; cam.setViewOffset(larg, alt, pe ? 0 : (larg - w) / 2, pe ? (alt - h) / 2 : 0, larg, alt);
  }
  // NH Motors: a câmera fica no veículo e a pessoa some até sair
  async function garagem() {
    if (prova || abrindo) return; abrindo = true; fechaFolha(); levanta(); aviso('Abrindo o mostruário…', 20000);
    try { cssDeProva(); const [g, c] = await Promise.all([import('./garagem.js?v=1'), contaDe()]); await c.recarrega().catch(() => {}); if (fim || !cena) return; const m = await g.abreGaragem({ cena, conta: c, L: LUGAR.motors, palco: { aviso }, onFim: saiDaMostra }); if (fim || !cena) return m.fecha(); mostra_(m); } catch (e) { if (fim || !cena) return; console.warn('mostruário', e); aviso('Não consegui abrir agora. Verifique a internet.'); } finally { abrindo = false; }
  }
  function mostra_(m) { nota.hidden = true; eu.corpo.play('idle', 0); eu.v = 0; prova = { mostra: m, est: m }; ui.classList.add('provando'); ui.append(m.box); chave = ''; acao.replaceChildren(); }
  function saiDaMostra() { prova = null; luzNormal(); cam.clearViewOffset(); ui.classList.remove('provando'); chave = ''; tamanho(); }
  function enquadraMostra(dt) { const m = prova.mostra, r = m.box.getBoundingClientRect(), pe = larg < alt, w = pe ? larg : r.left, h = pe ? r.top : alt; eu.corpo.root.visible = false; cam.setViewOffset(larg, alt, pe ? 0 : (larg - w) / 2, pe ? (alt - h) / 2 : 0, larg, alt); m.quadro(dt, cam, w / alt, pe ? h / alt : 1); cam.updateProjectionMatrix(); }
  // luz de estúdio: só muda a força, a cor e o lado das três luzes que a cena já tem, para a pele e os fios aparecerem na cor certa
  const corHemi = [new THREE.Color(0xfff1e4), new THREE.Color(0x6a4a36)]; let hemiAntes = null;
  function luzDeProva() { const { hemi, sol, lado } = cena.luzes, [X, Y, Z, yaw] = prova.mostra ? prova.mostra.luz : [eu.x, eu.y, eu.z, eu.yaw], fx = -Math.sin(yaw), fz = -Math.cos(yaw); hemiAntes ||= [hemi.color.clone(), hemi.groundColor.clone(), sol.color.clone(), sol.position.clone(), lado.position.clone()]; hemi.color.copy(corHemi[0]); hemi.groundColor.copy(corHemi[1]); hemi.intensity = .75; lado.color.set(0xfff0e0); lado.intensity = 1.9; lado.position.set(X + fx * 4 + fz * 3, Y + 4.5, Z + fz * 4 - fx * 3); lado.target.position.set(X, Y + 1, Z); sol.color.set(0xffb765); sol.intensity = 1.5; sol.position.set(-fx * 6 - fz * 4, 4, -fz * 6 + fx * 4); }
  function luzNormal() { if (!hemiAntes || !cena) return; const { hemi, sol, lado } = cena.luzes, a = hemiAntes; hemi.color.copy(a[0]); hemi.groundColor.copy(a[1]); sol.color.copy(a[2]); sol.position.copy(a[3]); lado.position.copy(a[4]); hemiAntes = null; }

  // música da própria casa, feita por código para o Club
  let disco = null; function batida(v) { if (v) { disco ||= Object.assign(new Audio(new URL('../club/assets/musica/set-teste.mp3', import.meta.url).href), { loop: true }); disco.volume = Math.min(1, conf.som * .8); disco.play().catch(() => {}); } else disco?.pause(); }

  // ---------- câmera ----------
  const cam = new THREE.PerspectiveCamera(50, 1, .1, 4000), olho = new THREE.Vector3(), mira = new THREE.Vector3(), q0 = new THREE.Quaternion(), M = new THREE.Matrix4(), cima = new THREE.Vector3(0, 1, 0); let alcance = 3, ratio = 1, maxR = 1, alvo = 60, lento = 0, folga = 0, calma = 0; const med = { n: 0, t: 0, fps: 0 };
  let larg = 0, alt = 0; function tamanho() { if (!renderer) return; const w = larg = box.clientWidth || innerWidth, h = alt = box.clientHeight || innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 64 : 50; cam.updateProjectionMatrix(); } on(window, 'resize', tamanho);
  function poe(dt) { // por cima do ombro, sem atravessar parede
    if (prova) return prova.mostra ? enquadraMostra(dt) : enquadra(dt);
    if (fixa) { const [p, a, f] = fixa; cam.position.set(...p); cam.lookAt(...a); const v = f * (cam.aspect > 1.9 ? .85 : .82); if (cam.fov !== v) { cam.fov = v; cam.updateProjectionMatrix(); } eu.corpo.root.visible = false; return; }
    const s = eu.assento, r = eu.corpo.root.position, y0 = r.y + (s ? 1.25 : 1.55), largo = clamp((cam.aspect - .8) / 1.2, 0, 1), lado = .5 * largo + .08, fx = -Math.sin(vista.yaw), fz = -Math.cos(vista.yaw), rx = -fz, rz = fx, cp = Math.cos(vista.pitch), sp = Math.sin(vista.pitch); let hx = r.x, hz = r.z; const sd = mundo.alcance(hx, y0, hz, rx, 0, rz, lado); if (sd >= lado) { hx += rx * lado; hz += rz * lado; } else { const k = Math.max(0, sd - .25); hx += rx * k; hz += rz * k; }
    const dx = -fx * cp, dy = sp, dz = -fz * cp, quer = mundo.alcance(hx, y0 + .12, hz, dx, dy, dz, vista.dist); alcance += (quer - alcance) * (quer < alcance ? 1 : Math.min(1, dt * 3.5)); olho.set(hx + dx * alcance, Math.max(r.y + .25, y0 + .12 + dy * alcance), hz + dz * alcance); cam.position.copy(olho); mira.set(olho.x - dx, olho.y - dy, olho.z - dz); cam.lookAt(mira); eu.corpo.root.visible = alcance > .7;
    if (voo) { voo.t += dt; const k = suave(clamp((voo.t - .7) / 3.2, 0, 1)), [p, a] = VISTAS.cidade; q0.copy(cam.quaternion); cam.position.set(...p).lerp(olho, k); M.lookAt(new THREE.Vector3(...p), new THREE.Vector3(...a), cima); cam.quaternion.setFromRotationMatrix(M).slerp(q0, k); eu.corpo.root.visible = true; if (k >= 1) voo = null; }
  }
  let ultimo = 0;
  function pinta(dt, t = performance.now()) { const d = !!dentroDe(eu.x, eu.z), p = fixa ? fixa[0] : [eu.x, 0, eu.z]; cena.update(t / 1000, p[0], p[2], dt, fixa ? true : !d, cam.position); if (prova) luzDeProva(); }
  function laco(t) {
    raf = 0; if (fim || !cena) return; raf = requestAnimationFrame(laco); if (document.hidden || pausa) { ultimo = t; return; } const gap = t - ultimo, dt = Math.min(.1, gap / 1000); if (low && gap < 24) return; ultimo = t; frame++; if (box.clientWidth && (box.clientWidth !== larg || box.clientHeight !== alt)) tamanho();
    if (calma > 0) calma -= Math.min(gap, 500); else if (gap < 500) { med.n++; med.t += gap; } if (med.t > 1200) { med.fps = Math.round(med.n * 1000 / med.t); med.n = med.t = 0; if (med.fps < alvo * .86) { lento++; folga = 0; } else { folga++; lento = 0; } if (lento >= 2 && ratio > .6) { ratio = Math.max(.6, ratio * .86); lento = 0; tamanho(); } else if (folga >= 8 && ratio < maxR && med.fps >= alvo * .97) { ratio = Math.min(maxR, ratio * 1.1); folga = 0; tamanho(); } }
    if (!voo && !fixa && !prova) anda(dt); else { eu.corpo.tick(dt); prova?.prof?.tick(dt); } for (const p of passeio) moveFigurante(p, dt); poe(dt); pinta(dt, t); if (frame % 8 === 0) { opcoes(); som?.atualiza(eu.x, eu.z); } renderer.info.reset(); renderer.render(cena.scene, cam);
  }

  // ---------- controles na tela ----------
  const ui = el('div', 'ui'), topo = el('div', 'top'), onde = el('p'), acao = el('div', 'acao'), nota = el('div', 'aviso'); nota.setAttribute('role', 'status'); nota.hidden = true;
  const icone = (d, label, fn) => { const b = btn('', fn, 'redondo'); b.innerHTML = svg(d); b.setAttribute('aria-label', label); b.title = label; return b; };
  function hud() {
    if (ui.childNodes.length) return; const im = el('img'), d = el('div'); im.src = new URL('../club/assets/emblema.webp', import.meta.url).href; im.alt = ''; d.append(el('h2', '', 'NeewHonor City'), onde); topo.append(im, d); const r = el('div', 'dir'); r.append(icone(I.danca, 'Dançar', () => folhaNome === 'danca' ? fechaFolha() : dancar()), icone(I.mapa, 'Mapa', () => folhaNome === 'mapa' ? fechaFolha() : mapa()), icone(I.ajuste, 'Ajustes', () => folhaNome === 'ajustes' ? fechaFolha() : ajustes()), icone(I.sair, 'Voltar ao lobby', fecha)); ui.append(topo, r, acao, nota);
    if (touch) { const j = el('div', 'joy'); j.append(el('b')); ui.append(j); manche(j); } else ui.append(el('p', 'teclas', 'WASD anda, Shift corre, mouse gira, E usa, M mapa')); box.append(ui);
  }
  let notaT = 0; function aviso(t, ms = 3400) { nota.textContent = t; nota.hidden = false; clearTimeout(notaT); notaT = setTimeout(() => { nota.hidden = true; }, ms); }
  let lista = [], chave = '';
  function opcoes() {
    const o = [], d = dentroDe(eu.x, eu.z, .1); let l = d, m = 1.9; if (!l && !eu.assento) for (const x of LUGARES) if (x.porta) { const k = Math.hypot(x.porta[0] - eu.x, x.porta[1] - eu.z); if (k < m && eu.y < 1.5) { m = k; l = x; } }
    if (prova) return; if (!voo && !fixa) { if (eu.assento) o.push(['Levantar', levanta]); else { if (l) o.push([l.acao, () => usa(l)]); let b = null, k = 1.25; for (const a of bancos) { if (!a.livre || Math.abs(a.y - eu.y) > .5) continue; const q = Math.min(Math.hypot(a.x - eu.x, a.z - eu.z), Math.hypot(a.frente[0] - eu.x, a.frente[1] - eu.z) + .2); if (q < k) { k = q; b = a; } } if (b) o.push(['Sentar', () => senta(b)]); } }
    const c = o.map(x => x[0]).join('|') + (l?.id || ''); lista = o; if (c !== chave) { chave = c; acao.replaceChildren(...o.slice(0, 2).map((x, i) => { const b = btn('', () => lista[i]?.[1]()); if (!touch && !i) b.append(el('kbd', '', 'E')); b.append(x[0]); return b; })); }
    let n = 'Rua comercial', dm = 9; for (const x of LUGARES) { const [a, b] = x.porta || x.volta, k = Math.hypot(a - eu.x, b - eu.z); if (k < dm) { dm = k; n = x.nome; } } if (d) n = d.nome; else if (Math.hypot(eu.x, eu.z) < 17) n = dm < 3.5 ? n : 'Praça central'; else if (dm === 9) n = eu.x > 30 ? 'Orla' : eu.z < -28 ? 'Calçadão da baía' : eu.z > 17 ? 'Rua comercial' : 'Jardins'; if (n !== nomeLugar) { nomeLugar = n; onde.textContent = n; }
  }
  function manche(j) { let id = null, cx = 0, cy = 0; const k = j.firstChild, R = 44, mv = e => { let x = e.clientX - cx, y = e.clientY - cy; const l = Math.hypot(x, y), m = Math.min(1, l / R); if (l) { x = x / l * m; y = y / l * m; } joy.x = x; joy.y = y; j.classList.toggle('corre', m > .94); k.style.transform = `translate(${x * R}px,${y * R}px)`; }, sai = e => { if (e.pointerId !== id) return; id = null; joy.x = joy.y = 0; j.classList.remove('corre'); k.style.transform = ''; }; j.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { j.setPointerCapture(id); } catch {} const b = j.getBoundingClientRect(); cx = b.left + b.width / 2; cy = b.top + b.height / 2; mv(e); }); j.addEventListener('pointermove', e => e.pointerId === id && mv(e)); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) j.addEventListener(t, sai); }
  const arrasta = new Map(); on(box, 'pointerdown', e => { if (e.target !== renderer?.domElement) return; if (voo) voo.t = 9; som ||= ambiente(); if (folha) fechaFolha(); arrasta.set(e.pointerId, [e.clientX, e.clientY]); try { renderer.domElement.setPointerCapture(e.pointerId); } catch {} document.activeElement?.blur?.(); });
  on(box, 'pointermove', e => { const d = arrasta.get(e.pointerId); if (!d) return; const k = (touch ? .0062 : .0046) * conf.sens; if (prova) { if (prova.mostra) prova.mostra.arrasta((e.clientX - d[0]) * k, (e.clientY - d[1]) * k); else prova.alvo += (e.clientX - d[0]) * k * 1.6; d[0] = e.clientX; d[1] = e.clientY; return; } vista.yaw -= (e.clientX - d[0]) * k; vista.pitch = clamp(vista.pitch + (e.clientY - d[1]) * k * .8, -.45, 1.05); d[0] = e.clientX; d[1] = e.clientY; }); for (const t of ['pointerup', 'pointercancel']) on(box, t, e => arrasta.delete(e.pointerId));
  on(box, 'wheel', e => { if (e.target === renderer?.domElement) { e.preventDefault(); if (prova?.mostra) prova.mostra.zoom(Math.exp(-e.deltaY * .0012)); else if (prova) prova.zoom = clamp(prova.zoom * Math.exp(-e.deltaY * .0012), .8, 1.8); else vista.dist = clamp(vista.dist + e.deltaY * .003, 1.6, 7); } }, { passive: false }); on(box, 'contextmenu', e => e.preventDefault());
  on(window, 'keydown', e => { if (pausa || !cena || !porta.hidden || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (prova) { if (e.code === 'Escape' && !prova.est.box.querySelector('dialog')) { e.preventDefault(); prova.est.sair(); } return; } if (voo) voo.t = 9; som ||= ambiente(); if (/^(Arrow|Key[WASD]$|Shift|Space)/.test(e.code)) { if (folha && /^Arrow/.test(e.code) && folha.contains(document.activeElement)) return; keys.add(e.code); if (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') e.preventDefault(); } if (e.repeat) return; if (e.code === 'KeyE') lista[0]?.[1](); else if (e.code === 'KeyM') folhaNome === 'mapa' ? fechaFolha() : mapa(); else if (e.code === 'Escape') { e.preventDefault(); folha ? fechaFolha() : ajustes(); } });
  on(window, 'keyup', e => keys.delete(e.code)); on(window, 'blur', () => keys.clear()); on(document, 'visibilitychange', () => { keys.clear(); som?.pausa(document.hidden); });

  // ---------- painéis ----------
  let folha = null, folhaNome = ''; function fechaFolha() { folha?.remove(); folha = null; folhaNome = ''; }
  function painel(nome, t) { fechaFolha(); folhaNome = nome; folha = el('div', 'folha'); const h = el('header'); h.append(el('h3', '', t), Object.assign(btn('×', fechaFolha), { ariaLabel: 'Fechar' })); folha.append(h); ui.append(folha); return folha; }
  function usa(l) {
    if (l.id === 'club' && acoes.club) return sai(() => acoes.club(() => openCity({ char: operador, acoes, em: 'club', onClose })), true);
    if (l.id === 'arena' && acoes.partida) return suspende(() => acoes.partida(() => sai(() => onClose())));
    if (l.id === 'arsenal' && acoes.arsenal) return suspende(() => acoes.arsenal());
    if (l.id === 'store' && acoes.loja) return suspende(() => acoes.loja({ char })); // módulo da NH Store; a promessa termina quando a loja fecha
    if (PROVA[l.id]) return provar(l.id); if (l.id === 'motors') return garagem();
    if (l.id === 'avatar' && acoes.avatar) return suspende(async () => { const r = await acoes.avatar({ char }); if (r?.avatar) { conta = null; char = 'eu'; await vesteEu(); } }); // módulo do Avatar Studio
    const f = painel('lugar', l.nome); f.append(el('p', '', l.texto), el('p', 'nota', /^(club|arena|arsenal)$/.test(l.id) ? 'Esta porta só funciona quando a cidade é aberta pelo lobby do jogo.' : 'Este espaço ainda está em construção. Você já pode passear por aqui; a compra e a personalização chegam em uma próxima etapa, e nada é cobrado agora.'));
  }
  // outra tela do jogo por cima: a cidade espera parada e continua do mesmo ponto
  async function suspende(f) { fechaFolha(); pausa = true; keys.clear(); som?.pausa(true); let novo = null; try { novo = await f(); } catch (e) { console.warn('cidade', e); if (!fim) aviso('Não consegui abrir agora. Verifique a internet.'); } if (fim) return; pausa = false; som?.pausa(false); if (char === 'eu' && conta) { const a = JSON.stringify(conta.eu); await conta.recarrega().catch(() => {}); if (!fim && JSON.stringify(conta.eu) !== a) await vesteEu().catch(e => console.warn('personagem', e)); } else if (typeof novo === 'string' && novo && novo !== char) { char = novo; try { await vesteEu(); } catch (e) { console.warn('operador', e); } } }
  // gestos: as danças grátis e as que já são da pessoa
  async function dancar() {
    const f = painel('danca', 'Dançar'); let c = null; try { c = await contaDe(); } catch {} if (folha !== f) return; const g = el('div', 'grade'), minhas = Object.entries(DANCAS).filter(([k, d]) => d.gratis || c?.meu(k)); minhas.forEach(([, d]) => g.append(btn(d.nome, () => { levanta(); eu.danca = d.clip; })));
    f.append(g, btn('Parar de dançar', () => { eu.danca = ''; })); if (minhas.length < Object.keys(DANCAS).length) f.append(el('p', 'nota', 'Mais danças na NH Dance, no andar de cima da NH Ink.'), btn('Traçar o caminho', () => { if (tracaRota('dance')) fechaFolha(); else aviso('Não achei um caminho a pé daqui.'); }));
  }
  function mapa() {
    const f = painel('mapa', 'Mapa'), cv = el('canvas', 'planta'), corpo = el('div', 'mapaCorpo'), ls = el('div', 'lugares'); f.classList.add('larga'); corpo.append(cv, ls); f.append(corpo);
    const W = 620, H = 520, e = 5, X = x => (x + 62) * e, Z = z => (z + 46) * e + 20; cv.width = W; cv.height = H; cv.setAttribute('aria-label', 'Planta da cidade'); const c = cv.getContext('2d');
    const risca = () => { c.fillStyle = '#16303f'; c.fillRect(0, 0, W, H); c.fillStyle = '#d9ccb4'; c.beginPath(); COSTA.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); c.closePath(); c.fill(); c.save(); c.clip(); c.fillStyle = '#6b5a47'; for (const s of cena.info.solidos) { if (s.y[1] - s.y[0] < .8 || s.c && s.c[2] < .5) continue; c.save(); if (s.c) { c.beginPath(); c.arc(X(s.c[0]), Z(s.c[1]), s.c[2] * e, 0, 7); c.fill(); } else { c.translate(X(s.b[0]), Z(s.b[1])); c.rotate(-s.b[4] * rad); c.fillRect(-s.b[2] * e, -s.b[3] * e, s.b[2] * 2 * e, s.b[3] * 2 * e); } c.restore(); } c.restore();
      if (rota) { c.strokeStyle = '#c77a00'; c.lineWidth = 5; c.setLineDash([9, 7]); c.beginPath(); rota.pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); c.stroke(); c.setLineDash([]); } c.font = '700 17px DM, sans-serif'; c.textAlign = 'center'; LUGARES.forEach((l, i) => { const [x, z] = l.porta || (l.id === 'praca' ? [0, 0] : l.volta); c.fillStyle = '#1b1407'; c.beginPath(); c.arc(X(x), Z(z), 13, 0, 7); c.fill(); c.fillStyle = '#ffd27a'; c.fillText(i + 1, X(x), Z(z) + 6); });
      c.save(); c.translate(X(eu.x), Z(eu.z)); c.rotate(-eu.yaw); c.fillStyle = '#d8261c'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 11); c.lineTo(0, 5); c.lineTo(-10, 11); c.closePath(); c.fill(); c.stroke(); c.restore(); }; risca();
    LUGARES.forEach((l, i) => { const b = btn('', () => { if (tracaRota(l.id)) { aviso('Siga as luzes até: ' + l.nome); fechaFolha(); } else aviso('Não achei um caminho a pé daqui.'); }); b.append(el('b', '', i + 1), l.nome); ls.append(b); }); const r = el('div', 'linha'); if (rota) r.append(btn('Apagar caminho', () => { limpaRota(); risca(); })); r.append(btn('Voltar à praça', () => { fechaFolha(); vai('praca'); limpaRota(); }), btn('Voltar ao lobby', fecha)); f.append(r);
  }
  function ajustes() {
    const f = painel('ajustes', 'Ajustes'), q = el('div', 'grade'); f.append(el('p', '', 'Qualidade da imagem')); [['auto', 'Automática'], ['leve', 'Leve'], ['alto', 'Alta']].forEach(([k, n]) => { const b = btn(n, () => { if (conf.q === k) return; conf.q = k; guarda.poe('qualidade', k); const p = { x: eu.x, z: eu.z, y: eu.y, yaw: eu.yaw }; desmonta(); entra(p); }, conf.q === k ? 'sel' : ''); b.setAttribute('aria-pressed', conf.q === k); q.append(b); }); f.append(q);
    f.append(el('p', '', 'Quem passeia')); const qs = el('div', 'grade'), ocupa = async (t, fn) => { if (abrindo) return; abrindo = true; levanta(); aviso(t, 9000); try { await fn(); nota.hidden = true; } catch (e) { console.warn(e); if (!fim) aviso('Não consegui trocar agora.'); } abrindo = false; if (!fim && folhaNome === 'ajustes') ajustes(); };
    for (const [k, n] of [['eu', 'Meu personagem'], [operador, 'Meu operador']]) { const on = (k === 'eu') === (char === 'eu'), b = btn(n, () => on || ocupa('Trocando…', async () => { char = k; await vesteEu(); guarda.poe('quem', char); }), on ? 'sel' : ''); b.setAttribute('aria-pressed', on); qs.append(b); } f.append(qs);
    if (char === 'eu' && conta) { const g = el('div', 'grade'), muda = (b, p) => ocupa('Trocando…', async () => { await conta.corpo(b, p); await vesteEu(); }), t = el('div', 'peles'); [['m', 'Corpo 1'], ['f', 'Corpo 2']].forEach(([k, n]) => { const b = btn(n, () => muda(k, conta.eu.skin), conta.eu.body === k ? 'sel' : ''); b.setAttribute('aria-pressed', conta.eu.body === k); g.append(b); }); ['#f0cdb4', '#d9a581', '#b57a55', '#85523a', '#4b2c22'].forEach((c, i) => { const b = btn('', () => muda(conta.eu.body, i), conta.eu.skin === i ? 'sel' : ''); b.style.background = c; b.setAttribute('aria-label', 'Tom de pele ' + (i + 1)); b.setAttribute('aria-pressed', conta.eu.skin === i); t.append(b); }); f.append(g, t); }
    const regua = (n, v, a, b, fn) => { const l = el('label', '', n), i = el('input'), o = el('output', '', Math.round(v * 100) + '%'); Object.assign(i, { type: 'range', min: a, max: b, step: .05, value: v }); i.addEventListener('input', () => { o.textContent = Math.round(i.value * 100) + '%'; fn(+i.value); }); l.append(i, o); return l; }; f.append(regua('Giro da câmera', conf.sens, .4, 2, v => { conf.sens = v; guarda.poe('sens', v); }), regua('Som do lugar', conf.som, 0, 1, v => { conf.som = v; guarda.poe('som', v); som?.volume(v); }));
    const r = el('div', 'linha'); r.append(btn('Voltar à praça', () => { fechaFolha(); vai('praca'); }), btn('Voltar ao lobby', fecha)); f.append(r);
  }

  // ---------- caminho a pé ----------
  let rota = null; function limpaRota() { if (rota?.luzes) { rota.luzes.removeFromParent(); rota.luzes.geometry.dispose(); rota.luzes.material.dispose(); } rota = null; }
  function tracaRota(id) { const l = LUGAR[id], fim_ = l.volta, pts = mundo.caminho([eu.x, eu.z], [fim_[0], fim_[1]]); if (!pts) return false; limpaRota(); const s = []; let resto = 1.2; for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i], L = Math.hypot(c - a, d - b); for (let t = resto; t < L; t += 1.3) { s.push([a + (c - a) * t / L, b + (d - b) * t / L]); resto = t + 1.3 - L; } if (L < resto) resto -= L; } const n = Math.min(s.length, 60), m = new THREE.InstancedMesh(new THREE.PlaneGeometry(.5, .5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: cena.glow, color: 0xffb52e, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), Math.max(1, n)), q = new THREE.Matrix4(); m.count = n; for (let i = 0; i < n; i++) m.setMatrixAt(i, q.makeTranslation(s[i][0], .045, s[i][1])); m.frustumCulled = false; m.renderOrder = 2; cena.scene.add(m); rota = { id, nome: l.nome, pts, fim: fim_, luzes: m, t: 0 }; return true; }

  // ---------- som do lugar: água da fonte e do mar, feito por código ----------
  function ambiente() {
    try { const A = new (window.AudioContext || window.webkitAudioContext)(), geral = A.createGain(), n = A.sampleRate * 3, buf = A.createBuffer(1, n, A.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b = (b + .03 * w) / 1.03; d[i] = b * 3 + w * .12; } for (let i = 0; i < 4000; i++) d[i] = d[i] * i / 4000 + d[n - 4000 + i] * (1 - i / 4000); const liga = (f, tipo) => { const s = A.createBufferSource(), fi = A.createBiquadFilter(), g = A.createGain(); s.buffer = buf; s.loop = true; s.loopEnd = (n - 4000) / A.sampleRate; fi.type = tipo; fi.frequency.value = f; g.gain.value = 0; s.connect(fi).connect(g).connect(geral); s.start(0, Math.random() * 2); return g; }; const fonte = liga(2600, 'lowpass'), mar = liga(420, 'lowpass'); geral.gain.value = conf.som; geral.connect(A.destination); A.resume?.(); let t = 0;
      return { atualiza(x, z) { const a = Math.hypot(x, z), m = Math.min(Math.abs(53 - x), Math.abs(z + 42)), q = dentroDe(x, z) ? .25 : 1; t += .13; fonte.gain.setTargetAtTime(.34 * q * Math.max(0, 1 - a / 26) ** 2, A.currentTime, .3); mar.gain.setTargetAtTime(.5 * q * (.35 + .65 * Math.max(0, 1 - m / 30)) * (.75 + .25 * Math.sin(t * .6)), A.currentTime, .4); }, volume(v) { geral.gain.value = v; }, pausa(p) { p ? A.suspend() : A.resume(); }, fim() { A.close(); } }; } catch { return null; }
  }

  // ---------- saída ----------
  function desmonta() { if (raf) cancelAnimationFrame(raf); raf = 0; limpaRota(); fechaFolha(); if (prova) { prova.mostra?.fecha(); prova.est?.box.remove(); prova.prof?.remove(); prova = null; hemiAntes = null; cam.clearViewOffset(); ui.classList.remove('provando'); disco?.pause(); } arrasta.clear(); keys.clear(); if (eu.corpo?.corpo) eu.corpo.remove(); eu.corpo = null; eu.assento = null; passeio = []; gente?.dispose(); gente = null; cena?.dispose(); cena = null; const r = renderer; renderer = null; if (r) { r.dispose(); r.forceContextLoss(); r.domElement.remove(); } chave = ''; lista = []; acao.replaceChildren(); }
  function sai(depois) { if (fim) return; fim = true; geracao++; desmonta(); som?.fim(); disco?.pause(); disco = null; clearTimeout(notaT); offs.forEach(f => f()); box.remove(); aberta = null; depois?.(); }
  const fecha = () => sai(onClose);
  entra(em);
  return { close: fecha, el: box, get pronta() { return !!cena && porta.hidden; }, // o resto é para os testes
    get estado() { return { x: eu.x, y: eu.y, z: eu.z, yaw: eu.yaw, v: eu.v, anim: eu.corpo?.anim, sentado: !!eu.assento, lugar: nomeLugar, acoes: lista.map(x => x[0]), fps: med.fps, ratio, low, pausa, voo: !!voo, rota: rota?.id || null, cam: cam.position.toArray(), pessoas: passeio.map(p => [p.x, p.z]), chamadas: renderer?.info.render.calls, tri: renderer?.info.render.triangles, mem: renderer && { ...renderer.info.memory } }; }, vai, usa: id => usa(LUGAR[id]), rota: tracaRota, gira(y, p) { vista.yaw = y; if (p != null) vista.pitch = p; }, provar, garagem, get prova() { return prova; }, get char() { return char; }, get conta() { return conta; }, corpo: () => eu.corpo, danca(k) { eu.danca = k; }, foto(v) { fixa = v ? (Array.isArray(v) ? v : VISTAS[v]) : null; if (v) { eu.x = fixa[0][0]; eu.z = fixa[0][2]; } else tamanho(); voo = null; ui.style.display = v ? 'none' : ''; }, mundo: () => mundo, cena: () => cena, cam, vista };
}
