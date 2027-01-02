// Central de equipamento: Arsenal, Operadores e Personagens (catálogo pago, personagens.js) em tela cheia, com os modelos 3D do jogo na frente do hangar.
// É só apresentação: lista, escolha e troca passam pela ponte NHLobbyBridge (index.html); posse e preço das skins ficam na aba Skins.
import * as THREE from 'three';
import * as PAINT from './weapon-paint.js?v=2';

// arquivo da vitrine e comprimento real em metros (o mesmo de lobby-hero.js: a pintura é medida em metros)
const GUNS = { pistol: ['pistol.glb?v=2', .26], rifle: ['arms_m4.glb', .72], sniper: ['rifle.glb', .72], mpistol: ['mpistol.glb', .21], smg: ['smg.glb', .58], carbine: ['carbine.glb', .6] };
const $ = id => document.getElementById(id);
const I = d => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = { play: I('<path d="M6 4v16l14-8z"/>'), pause: I('<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>'), max: I('<path d="M8 3H3v5m13-5h5v5M8 21H3v-5m13 5h5v-5"/>'), min: I('<path d="M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5"/>'), ok: I('<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>'), go: I('<path d="M5 12h14m-7-7 7 7-7 7"/>'), tick: I('<path d="m5 12.500 5 5L20 7"/>') };

// getStudio() devolve o desenhista compartilhado com o lobby; character(chave) o arquivo do operador; drop(chave) esquece esse arquivo
export function createGear({ api, shop, look = () => null, getStudio, character, drop, base, reduced, onClose }) {
  const dialog = $('nhInspect'), view = $('nhInspectCanvas'), still = $('nhModelFallback'), status = $('nhViewStatus'), stage = $('geStage');
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(33, 1, .05, 30), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, .01, 30), items = new Map();
  const sun = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); return l; };
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3226, .35)); const front = sun(0xfff1e0, 1.5, .8, 1.3, 1.8), rims = [sun(0xffa850, 1, 2.4, 1.4, -2), sun(0x6f9dff, 1, -2.6, 1.2, -1.6)]; // contraluz quente e azul do hangar
  let mode = 'character', item = null, failed = false, token = 0, raf = 0, last = 0, yaw = 0, tilt = 0, drag = null, dirty = true, moving = true, busy = false, toastT = 0;
  const picked = { character: '', weapon: '', persona: '' }, suit = () => { const l = look(); return l && !l.persona ? l : null; }; // suit: a roupa da NH Store

  const list = () => mode === 'persona' ? shop.items() : mode === 'character' ? api.characters() : api.weapons(), worn = () => mode === 'persona' ? shop.worn() : mode === 'character' ? shop.worn() ? '' : api.character() : api.weapon();
  const skin = () => { const c = api.skin(); return (window.NHSKINS || []).find(s => s.code === (c || '')) || null; };

  // ---- modelos ----
  async function showroom(s, path) {
    const folder = new URL('showroom/', base);
    if (path === 'carbine.glb') {
      try {
        const chunks = await Promise.all([0, 1, 2].map(async n => { const r = await fetch(new URL(`carbine.part${n}.glb`, folder)); if (!r.ok) throw Error('parte da vitrine indisponível'); return new Uint8Array(await r.arrayBuffer()); }));
        const size = [9000000, 9000000, 8401740]; if (chunks.some((c, i) => c.byteLength !== size[i])) throw Error('parte da vitrine incompleta');
        const bytes = new Uint8Array(size.reduce((a, b) => a + b, 0)); let at = 0; for (const c of chunks) { bytes.set(c, at); at += c.length; }
        return await s.weaponLoader.parseAsync(bytes.buffer, folder.href);
      } catch (e) { /* segue para o arquivo único */ }
    }
    return s.weaponLoader.loadAsync(new URL(path, folder).href).catch(() => s.weaponLoader.loadAsync(new URL(path, base).href));
  }
  function frame(obj, size) { // centraliza e deixa a maior medida com o tamanho pedido
    obj.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(obj), z = box.getSize(new THREE.Vector3()); if (!Number.isFinite(z.length()) || z.length() < .001) throw Error('Modelo vazio');
    const inner = new THREE.Group(), root = new THREE.Group(), k = size / Math.max(z.x, z.y, z.z); inner.add(obj); inner.position.copy(box.getCenter(new THREE.Vector3())).negate(); root.add(inner); root.scale.setScalar(k); root.visible = false; scene.add(root); return { root, bounds: z.multiplyScalar(k) };
  }
  async function makeGun(s, key) {
    const [file, len] = GUNS[key], g = (await showroom(s, file)).scene, rm = []; g.traverse(o => { if (o.isSkinnedMesh || o.name === 'Mag2') rm.push(o); }); rm.forEach(o => o.removeFromParent());
    const inner = new THREE.Group(), wrap = new THREE.Group(), turn = new THREE.Group(), gun = new THREE.Group(), side = new THREE.Group(); inner.add(g); if (key === 'rifle') inner.rotation.y = -Math.PI / 2; wrap.add(inner); wrap.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(key === 'rifle' && g.getObjectByName('Main_M4_D_0') || wrap); inner.position.sub(box.getCenter(new THREE.Vector3())); wrap.scale.setScalar(len / box.getSize(new THREE.Vector3()).x);
    turn.rotation.y = -Math.PI / 2; turn.add(wrap); gun.add(turn); PAINT.measure(gun); side.rotation.y = Math.PI / 2; side.add(gun); return { ...frame(side, 1.5), gun };
  }
  function walkOf(m, clips, key) {
    const name = c => c.name.toLowerCase().replace(/[^a-z0-9]+/g, '_'), no = /crouch|prone|squat|combat|back|left|right|turn|side/;
    const walk = (key === 'luna' || key === 'maya') && clips.find(c => name(c) === 'walking_woman') || clips.find(c => /^(walking|walk)(_|$)/.test(name(c)) && !no.test(name(c))) || clips.find(c => /(^|_)walk(ing)?(_|$)/.test(name(c)) && !no.test(name(c)));
    const clip = walk || clips.find(c => /(^|_)(idle|breathing)(_|$)/.test(name(c)) && !no.test(name(c))); if (!clip) return {};
    const c = clip.clone(); let start = Infinity; for (const t of c.tracks) if (t.times.length) start = Math.min(start, t.times[0]);
    for (const t of c.tracks) { // anda sem sair do lugar
      if (Number.isFinite(start) && start > 0) for (let i = 0; i < t.times.length; i++) t.times[i] -= start;
      if (/(hips|pelvis|root)\.position$/i.test(t.name) && t.getValueSize() === 3) { const v = t.values; for (let i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; } }
    }
    c.resetDuration(); const mixer = new THREE.AnimationMixer(m); mixer.clipAction(c).play(); mixer.update(0); return { mixer };
  }
  // o operador em uso aparece com a roupa da NH Store que a pessoa escolheu
  const model = key => key === api.character() && suit()?.key || key, used = () => shop.worn() || model(api.character());
  function load(kind, name) {
    const key = kind === 'character' ? model(name) : name, id = (kind === 'weapon' ? kind : 'character') + ':' + key; if (items.has(id)) return items.get(id);
    const old = [...items.keys()].filter(i => i.startsWith('character:') && i !== 'character:' + used()); if (kind !== 'weapon' && old.length > 4) release([old[0]]); // celular: poucos corpos na memória
    const p = getStudio().then(async s => { scene.environment = s.environment; if (kind === 'weapon') return makeGun(s, key); const g = await character(key); return { ...frame(g.scene, 1.8), ...walkOf(g.scene, g.animations, key) }; });
    items.set(id, p); p.catch(() => { if (items.get(id) === p) items.delete(id); }); return p;
  }
  function free(root) {
    root.removeFromParent(); root.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); o.skeleton?.dispose(); for (const m of new Set([o.material, o.userData.orig].flat())) if (m) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose(); } });
  }
  // ao fechar, larga tudo menos o operador em uso, que o lobby também desenha
  function release(only) {
    for (const [id, p] of items) { const [kind, key] = id.split(':'); if (only ? !only.includes(id) : kind === 'character' && key === used()) continue; items.delete(id); p.then(x => { free(x.root); if (kind === 'character') drop(key); }, () => {}); }
  }

  // ---- desenho ----
  function draw(s) {
    const cw = view.clientWidth, ch = view.clientHeight; if (!cw || !ch) return;
    const k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.5e6 / (cw * ch))), w = Math.round(cw * k), h = Math.round(ch * k), a = w / h; if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
    const gun = mode === 'weapon'; scene.environmentIntensity = gun ? .75 : .5; front.intensity = gun ? 1.7 : 1.5; rims[0].intensity = gun ? 1.2 : 4; rims[1].intensity = gun ? 1.2 : 3;
    let c = cam;
    if (gun) { c = flat; const r = Math.hypot(item.bounds.x, item.bounds.z) / 2, up = item.bounds.y / 2 + r * Math.sin(Math.abs(tilt)), half = Math.max(r / a, up) * 1.04; flat.left = -half * a; flat.right = half * a; flat.top = half; flat.bottom = -half; flat.position.set(0, 0, 4); }
    else { cam.aspect = a; const f = Math.tan(cam.fov * Math.PI / 360); cam.position.set(0, 0, Math.max(1.03 / f, .6 / (f * a))); } // corpo inteiro, também no meio do passo
    c.lookAt(0, 0, 0); c.updateProjectionMatrix(); item.root.visible = true; item.root.rotation.set(tilt, yaw, 0, 'YXZ');
    s.renderer.setSize(w, h, false); s.renderer.render(scene, c); const g = view.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(s.renderer.domElement, 0, 0, w, h); item.root.visible = false;
  }
  let studio = null;
  function tick(now) {
    raf = 0; if (!dialog.open || document.hidden || !item || !studio) return; const live = moving && !drag && (mode === 'weapon' || item.mixer);
    if (now - last >= 15 && (live || dirty || moving && item.mixer)) { const dt = Math.min(.05, (now - last) / 1000); last = now; dirty = false; if (moving) { if (item.mixer) item.mixer.update(dt); else if (live && mode === 'weapon') yaw += dt * .7; } draw(studio); }
    if (moving || dirty || drag) wake();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }
  const redraw = () => { dirty = true; wake(); };

  // ---- interface ----
  function label(b, icon, text) { b.innerHTML = icon; b.title = text; b.setAttribute('aria-label', text); }
  function playBtn() { const b = $('gePlay'); b.hidden = !item || mode !== 'weapon' && !item.mixer; label(b, moving ? ICON.pause : ICON.play, mode === 'weapon' ? moving ? 'Parar giro' : 'Girar arma' : moving ? 'Pausar caminhada' : 'Continuar caminhada'); }
  function expand(on) { dialog.classList.toggle('big', on); label($('geBig'), on ? ICON.min : ICON.max, on ? 'Reduzir' : 'Ampliar'); redraw(); }
  function toast(name, text, bad) { const t = $('nhEquipStatus'); clearTimeout(toastT); t.replaceChildren(...[name, text].filter(Boolean).map(x => { const s = document.createElement('span'); s.textContent = x; return s; })); t.classList.toggle('bad', !!bad); toastT = setTimeout(() => t.replaceChildren(), bad ? 5000 : 2200); }
  function cards() {
    $('nhChoices').replaceChildren(...list().map(x => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'geCard'; b.dataset.k = x.key; b.innerHTML = `<img alt="" draggable="false" src="assets/equip/${x.code || x.key}.webp"><b></b><i hidden>${ICON.tick}</i>`; b.querySelector('b').textContent = x.name; if (x.code && !x.owned) { const p = document.createElement('u'); p.className = 'notr'; p.textContent = x.tag; b.append(p); }
      b.onclick = () => { if (x.key !== picked[mode] || failed) select(x.key); }; return b;
    }));
  }
  function describe() {
    const all = list(), key = picked[mode], x = all.find(i => i.key === key), now = worn(), on = now === key, guest = mode === 'character' && !api.hasProfile(), gun = mode === 'weapon', pay = mode === 'persona' && !x.owned;
    $('geSerie').textContent = gun ? 'Arsenal virtual' : mode === 'persona' ? x.owned ? 'Seu personagem' : 'Personagem à venda' : 'Operador'; $('geNum').textContent = String(all.indexOf(x) + 1).padStart(2, '0') + ' / ' + String(all.length).padStart(2, '0');
    $('nhInspectTitle').textContent = x.name; const dress = mode === 'character' && suit(), info = dress ? on ? 'Com a sua roupa da NH Store' : 'Sua roupa da NH Store aparece no lugar do uniforme' : (x.detail || '').replace(x.name + ', ', ''); $('nhInspectDetail').textContent = info.charAt(0).toUpperCase() + info.slice(1); const sk = gun && skin(); $('geSkin').hidden = !sk; $('geSkinN').textContent = sk ? sk.name : '';
    for (const b of $('nhChoices').children) { const me = b.dataset.k === now; b.setAttribute('aria-pressed', b.dataset.k === key); b.querySelector('i').hidden = !me; b.setAttribute('aria-label', x && all.find(i => i.key === b.dataset.k).name + (me ? ', em uso' : '')); }
    const q = $('nhEquip'); q.disabled = on || guest || busy; q.classList.toggle('on', on); q.innerHTML = on ? ICON.ok + '<span></span>' : '<span></span>' + ICON.go; q.querySelector('span').textContent = busy && mode === 'persona' ? 'Aguarde…' : on ? gun ? 'Equipada' : 'Equipado' : pay ? x.sale ? 'Comprar · ' + x.tag : 'Em breve' : 'Equipar'; if (pay && !x.sale) q.disabled = true;
    $('geNote').hidden = !guest; $('nhSkins').hidden = !gun;
  }
  function select(key) {
    picked[mode] = key; yaw = 0; tilt = 0; item = null; failed = false; drag = null; const my = ++token, kind = mode, x = list().find(i => i.key === key); moving = kind !== 'weapon' && !reduced.matches; describe(); playBtn();
    $('nhGestureHint').hidden = true; status.textContent = 'Carregando modelo 3D…'; view.getContext('2d').clearRect(0, 0, view.width, view.height); stage.classList.add('wait');
    still.hidden = false; still.src = kind !== 'character' ? `assets/equip/${x.code || key}.webp` : `assets/chars/${x.file}.webp`; if (kind === 'character' && model(key) !== key) still.hidden = true;
    Promise.all([getStudio(), load(kind, key), kind === 'weapon' ? PAINT.load(api.skin()).catch(e => { console.warn('pintura', e); return null; }) : null]).then(([s, it, paint]) => {
      if (my !== token || !dialog.open) { if (!dialog.open) release(); return; }
      if (it.gun) PAINT.apply(it.gun, key, paint); studio = s; item = it; still.hidden = true; stage.classList.remove('wait'); status.textContent = kind !== 'weapon' && !it.mixer ? 'Caminhada ainda não disponível para este operador.' : ''; $('nhGestureHint').hidden = !!status.textContent; playBtn(); last = 0; redraw();
    }).catch(e => { console.warn('central de equipamento', e); if (my !== token) return; failed = true; stage.classList.remove('wait'); status.textContent = 'Modelo 3D indisponível. Você ainda pode selecionar o equipamento.'; });
  }
  function setMode(m) { mode = m; dialog.classList.toggle('guns', m === 'weapon'); for (const b of dialog.querySelectorAll('[data-nh-mode]')) b.setAttribute('aria-pressed', b.dataset.nhMode === m); dialog.classList.toggle('shop', m === 'persona'); cards(); select(picked[m] || worn() || (m === 'persona' ? list()[0].key : api.character())); }
  function step(d) { const all = list(), i = all.findIndex(x => x.key === picked[mode]); select(all[(i + d + all.length) % all.length].key); }
  // só aqui o equipamento muda; o visto verde segue o que o jogo confirmou
  async function equip() {
    if (busy) return; const kind = mode, key = picked[kind], x = list().find(x => x.key === key), name = x.name; let ok = false; busy = true; describe();
    if (kind === 'persona' && !x.owned) { // compra: a confirmação, a cobrança e os avisos ficam em personagens.js
      let r = '', bad = ''; try { r = await shop.buy(x); } catch (e) { bad = e.message; } busy = false; if (r === 'sair') return dialog.close(); if (!dialog.open || mode !== kind) return;
      cards(); if (!list().some(i => i.key === picked.persona)) picked.persona = list()[0]?.key; if (!picked.persona) return setMode('character'); describe(); if (bad) toast('', bad, true); else if (r === 'ok') toast(name, 'é seu. Toque em Equipar.'); return;
    }
    try { if (kind === 'persona') await shop.use(x.code); else { if (kind === 'character' && shop.worn()) await shop.use(null); await (kind === 'character' ? api.equipCharacter(key) : api.equipWeapon(key)); }
      ok = (kind === 'persona' ? shop.worn() : kind === 'character' ? !shop.worn() && api.character() : api.weapon()) === key; } catch (e) { console.warn('equipar', e); }
    busy = false; if (!dialog.open) return; describe(); if (ok && kind === 'character' && suit() && picked[mode] === key) select(key); ok ? toast(name, 'Em uso') : toast('', 'Não deu para equipar. O equipamento anterior continua em uso.', true);
  }

  $('nhInspectClose').onclick = () => dialog.close(); $('gePrev').onclick = () => step(-1); $('geNext').onclick = () => step(1); $('nhEquip').onclick = equip;
  $('nhSkins').onclick = () => { dialog.close(); api.skins(); };
  $('gePlay').onclick = () => { moving = !moving; last = performance.now(); playBtn(); redraw(); }; $('geBig').onclick = () => expand(!dialog.classList.contains('big'));
  dialog.querySelectorAll('[data-nh-mode]').forEach(b => b.onclick = () => { if (b.dataset.nhMode !== mode) setMode(b.dataset.nhMode); });
  dialog.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (e.key === 'Escape' && dialog.classList.contains('big')) { e.preventDefault(); expand(false); } else if (d && !e.altKey && !e.ctrlKey && !e.metaKey && !dialog.classList.contains('big')) { e.preventDefault(); step(d); } });
  dialog.addEventListener('cancel', e => { if (dialog.classList.contains('big')) { e.preventDefault(); expand(false); } }); // botão voltar do celular
  dialog.addEventListener('close', () => { token++; item = null; drag = null; cancelAnimationFrame(raf); raf = 0; expand(false); clearTimeout(toastT); $('nhEquipStatus').replaceChildren(); still.removeAttribute('src'); still.hidden = true; release(); onClose(); });
  view.addEventListener('pointerdown', e => { if (!item || drag || !e.isPrimary) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { view.setPointerCapture(e.pointerId); } catch (x) {} });
  view.addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; yaw += (e.clientX - drag.x) * .012; const lim = mode === 'weapon' ? .28 : .4; tilt = Math.max(-lim, Math.min(lim, tilt + (e.clientY - drag.y) * .006)); drag.x = e.clientX; drag.y = e.clientY; redraw(); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(ev, () => { drag = null; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && dialog.open) { last = 0; redraw(); } }); new ResizeObserver(() => { if (dialog.open) redraw(); }).observe(view);
  return { get open() { return dialog.open; }, show(m) { if (dialog.open) return; picked.character = picked.weapon = picked.persona = ''; const tab = on => { dialog.querySelector('[data-nh-mode=persona]').hidden = !on; }; tab(shop.on()); dialog.showModal(); if (m === 'character' && shop.on() && shop.worn()) m = 'persona'; setMode(m);
      shop.refresh().then(on => { if (!dialog.open) return; tab(on); if (mode === 'persona' && !busy) on ? (cards(), describe()) : setMode('character'); }); dialog.querySelector(`[data-nh-mode=${m}]`).focus(); } };
}
