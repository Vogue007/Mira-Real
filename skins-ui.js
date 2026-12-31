// Aba Skins da Temporada: grade de cartas, filtros, favoritas, carta holográfica grande e prévia da pintura na arma 3D.
// Posse, preço e skin equipada vêm do servidor. O catálogo (skins-catalog.js) só dá nome, arte e pintura.
(function () {
  const P = 'assets/skins/', PER = 8, $ = (r, s) => r.querySelector(s), KEY_FX = 'nh_holo';
  const reduce = matchMedia('(prefers-reduced-motion:reduce)'), slow = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const I = d => `<svg aria-hidden="true" viewBox="0 0 24 24">${d}</svg>`, STAR = I('<path d="M12 2.5 15 9l7 .8-5.2 5 1.4 7L12 18l-6.2 3.8 1.4-7-5.2-5L9 9Z"/>'), NEXT = I('<path d="m9 5 7 7-7 7"/>'), PREV = I('<path d="m15 5-7 7 7 7"/>'), CLOSE = I('<path d="M5 5l14 14m0-14L5 19"/>');
  const GUN = [['rifle', 'Fuzil'], ['carbine', 'Carabina'], ['smg', 'Submetralhadora'], ['sniper', 'Rifle'], ['pistol', 'Pistola'], ['mpistol', 'Pistola Auto']];
  let X = null, box = null, L = [], sel = null, page = 0, filter = 'all', opened = false, favs = new Set(), favKey = '', dlg = null, mode = 'carta', gun = 'rifle', viewer = null, turn = 0;
  const fx = () => { const v = get(KEY_FX); return !reduce.matches && (v == null ? !slow : v === '1'); };

  function list(d) {
    const mine = new Map(d.items.map(i => [i.code, i])), eq = d.equipped || '';
    const all = (window.NHSKINS || []).map(s => { const i = s.code ? mine.get(s.code) : { owned: true }; mine.delete(s.code); return { ...s, ...(i ? { owned: !!i.owned, buyable: !!i.buyable, price: i.price } : { soon: true }), eq: s.code === eq }; });
    // item do servidor que ainda não tem carta: aparece com a arte da original
    for (const i of mine.values()) all.push({ code: i.code, num: '01', name: i.name.replace('Pintura ', ''), cor: '#dae6f5', level: 1, rarity: 'Comum', finish: 'silver', desc: '', owned: !!i.owned, buyable: !!i.buyable, price: i.price, eq: i.code === eq });
    return all;
  }
  const state = s => s.eq ? 'Equipada' : s.soon ? 'Em breve' : s.owned ? 'Disponível' : s.buyable ? X.nc(s.price) + ' NC' : 'Bloqueada';
  const kind = s => s.eq ? 'eq' : s.soon ? 'soon' : s.owned ? 'own' : s.buyable ? 'buy' : 'lock';
  const shown = () => L.filter(s => filter === 'all' || (filter === 'fav' ? favs.has(s.code) : s.level === +filter));
  const pick = () => L.find(s => s.code === sel) || L[0];

  // carta grande: camadas com profundidade quando os reflexos estão ligados; senão, a imagem pronta
  function card(host, s) {
    host.replaceChildren(); const c = document.createElement('div'); c.className = 'skCard'; host.append(c);
    const img = document.createElement('img'); img.src = P + s.num + '.webp'; img.alt = `${s.name}, ${s.rarity}`; img.draggable = false; c.append(img);
    if (!fx() || !window.HOLO) return;
    const f = P + s.num, h = document.createElement('div'); h.className = 'skHolo'; c.append(h);
    const C = HOLO.card(h, { subject: f + '_s.webp', background: f + '_b.webp', line: f + '_l.webp', frame: f + '_t.webp', accent: s.cor, finish: s.finish, scale: 1, depth: .38, bgDepth: -.3, foil: s.level > 4 ? .85 : .7, fx: s.fx });
    if (C.wrap.classList.contains('flat')) h.remove();
  }
  function action(b, s) { // botão principal: usa o mesmo fluxo de equipar e comprar de sempre
    const [t, on] = s.eq ? ['Equipada', 0] : s.soon ? ['Em breve', 0] : s.owned ? ['Equipar', 1] : s.buyable ? ['Comprar por ' + X.nc(s.price) + ' NC', 1] : ['Bloqueada', 0];
    b.textContent = t; b.disabled = !on; b.className = on ? 'gold skDo' : 'skDo'; b.onclick = async () => { b.disabled = true; try { await (s.owned ? X.equip(s) : X.buy(s)); } finally { if (b.isConnected && !pick().eq) b.disabled = false; } };
  }
  const why = s => !s.soon && !s.owned && !s.buyable ? 'Convide 5 amigos para ganhar esta skin.' : '';
  function star(b, s) { b.innerHTML = STAR; const on = favs.has(s.code); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Tirar das favoritas' : 'Favoritar carta'); b.onclick = () => toggleFav(s); }
  function toggleFav(s) {
    favs.has(s.code) ? favs.delete(s.code) : favs.add(s.code); put(favKey, JSON.stringify([...favs]));
    const v = shown(); if (filter === 'fav' && v.length && !favs.has(sel)) sel = v[0].code;
    if (filter === 'fav' && !v.length && dlg?.open) dlg.close(); fit(); grid(); panel(true); if (dlg?.open) zoom(true);
  }
  function fit() { const v = shown(), i = v.findIndex(s => s.code === sel); page = i < 0 ? Math.min(page, Math.max(0, Math.ceil(v.length / PER) - 1)) : Math.floor(i / PER); }
  function grid(focus) {
    const v = shown(), pages = Math.max(1, Math.ceil(v.length / PER)), g = $(box, '.skGrid'); g.replaceChildren();
    for (const s of v.slice(page * PER, page * PER + PER)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'skT ' + kind(s); b.dataset.k = s.code; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', s.code === sel); b.tabIndex = s.code === sel ? 0 : -1;
      b.innerHTML = `<img alt="" draggable="false" src="${P + s.num}_m.webp"><small></small>${favs.has(s.code) ? '<i>' + STAR + '</i>' : ''}`; $(b, 'small').textContent = state(s); b.setAttribute('aria-label', `${s.name}, ${s.rarity}, ${state(s)}`); g.append(b);
    }
    if (!g.querySelector('[tabindex="0"]') && g.firstElementChild) g.firstElementChild.tabIndex = 0;
    if (!v.length) { const p = document.createElement('p'); p.className = 'skNone'; p.textContent = filter === 'fav' ? 'Toque na estrela de uma carta para guardá-la aqui.' : 'Nenhuma carta aqui.'; g.append(p); }
    if (focus) g.querySelector('[aria-checked=true]')?.focus();
    box.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === filter)); const r = $(box, 'select'); r.value = +filter ? filter : ''; r.classList.toggle('on', !!+filter);
    const pg = $(box, '.skPg'); pg.style.visibility = pages < 2 ? 'hidden' : ''; $(pg, 'span').textContent = `${page + 1} / ${pages}`; $(pg, '.p').disabled = !page; $(pg, '.n').disabled = page + 1 >= pages;
    $(box, '.skP').hidden = !v.length;
  }
  function panel(keep) {
    const s = pick(), p = $(box, '.skP'); if (!keep) card($(p, '.skBig'), s);
    const i = $(p, '.skInf'); $(i, 'h2').textContent = s.name; const r = $(i, '.rar'); r.textContent = s.rarity; r.style.color = s.cor; $(i, '.st').textContent = state(s); $(i, '.st').className = 'st ' + kind(s); $(i, '.ds').textContent = why(s) || s.desc; action($(i, '.skDo'), s); star($(i, '.fav'), s);
  }
  function choose(code, focus) { sel = code; fit(); grid(focus); panel(); }
  const go = d => { const n = page + d; if (n < 0 || n * PER >= shown().length) return; page = n; sel = shown()[n * PER].code; grid(); panel(); };
  const step = d => { const v = shown(); if (v.length < 2) return; const i = v.findIndex(s => s.code === sel); choose(v[(i + d + v.length) % v.length].code); zoom(); };

  // ---- inspeção em tela cheia: a carta ou a pintura na arma ----
  function build() {
    dlg = document.createElement('dialog'); dlg.id = 'skZoom'; dlg.className = 'nh'; dlg.setAttribute('aria-label', 'Inspecionar skin');
    dlg.innerHTML = `<div class="zTop"><div class="zSeg" role="group" aria-label="O que ver"><button type="button" data-m="carta">Carta</button><button type="button" data-m="arma">Na arma</button></div><button type="button" class="ic fav"></button><button type="button" class="ic x" aria-label="Fechar">${CLOSE}</button></div>
<button type="button" class="ic pv" aria-label="Carta anterior">${PREV}</button><div class="zMid"><div class="zCard"></div><div class="z3d"><canvas aria-label="Arma pintada. Arraste para girar."></canvas><p role="status"></p></div></div><button type="button" class="ic nx" aria-label="Próxima carta">${NEXT}</button>
<div class="zInf"><h2></h2><p class="zs"><b></b> <span></span></p><p class="ds"></p><div class="zG" role="radiogroup" aria-label="Arma">${GUN.map(([k, n]) => `<button type="button" role="radio" data-g="${k}">${n}</button>`).join('')}</div><button type="button" class="skDo"></button></div>`;
    (document.getElementById('nhLayer') || document.body).append(dlg);
    $(dlg, '.x').onclick = () => dlg.close(); $(dlg, '.pv').onclick = () => step(-1); $(dlg, '.nx').onclick = () => step(1);
    dlg.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; zoom(); }); dlg.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { gun = b.dataset.g; zoom(); });
    dlg.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); step(d); } });
    dlg.addEventListener('close', () => { turn++; $(dlg, '.zCard').replaceChildren(); viewer?.close(); viewer = null; if (box?.isConnected) { panel(); box.querySelector('.skT[aria-checked=true]')?.focus({ preventScroll: true }); } });
  }
  function open(m) { if (!dlg) build(); mode = m; if (!dlg.open) { $(box, '.skBig').replaceChildren(); dlg.showModal(); } zoom(); $(dlg, '.x').focus(); }
  async function zoom(keep) {
    if (!dlg?.open) return; const s = pick(), arma = mode === 'arma'; dlg.classList.toggle('em3d', arma); dlg.style.setProperty('--ac', s.cor);
    dlg.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode)); dlg.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-checked', b.dataset.g === gun));
    $(dlg, 'h2').textContent = s.name; $(dlg, '.zs b').textContent = s.rarity; $(dlg, '.zs span').textContent = state(s); $(dlg, '.zs span').className = kind(s); $(dlg, '.ds').textContent = why(s) || s.desc; star($(dlg, '.fav'), s); action($(dlg, '.skDo'), s);
    const one = shown().length < 2; $(dlg, '.pv').disabled = $(dlg, '.nx').disabled = one; if (keep) return;
    if (!arma) { turn++; viewer?.close(); viewer = null; card($(dlg, '.zCard'), s); return; }
    $(dlg, '.zCard').replaceChildren(); const my = ++turn, st = $(dlg, '.z3d p'); st.textContent = 'Carregando…';
    try { const m = await import('./skin-viewer.js?v=1'); if (my !== turn) return; viewer = viewer || m.open($(dlg, 'canvas'), reduce.matches); await viewer.show(gun, s.code); if (my === turn) st.textContent = ''; }
    catch (e) { console.warn('[skins]', e); if (my === turn) st.textContent = 'Não consegui abrir a arma em 3D neste aparelho.'; }
  }

  function draw(el, ctx, d) {
    const again = opened; X = ctx; box = el; L = list(d); favKey = 'nh_fav_skins:' + ctx.user; try { favs = new Set(JSON.parse(get(favKey) || '[]')); } catch (e) { favs = new Set(); }
    if (!ctx.keep || !again || !L.some(s => s.code === sel)) { filter = 'all'; sel = (L.find(s => s.eq) || L[0]).code; }
    opened = true; fit();
    el.innerHTML = `<div class="skv"><div class="skL"><div class="skBar" role="group" aria-label="Filtrar cartas"><button type="button" data-f="all">Todas</button><button type="button" data-f="6">Super-raras</button><button type="button" data-f="fav" aria-label="Favoritas">${STAR}</button><select aria-label="Raridade"><option value="">Raridade</option>${[1, 2, 3, 4, 5, 6].map((n, i) => `<option value="${n}">${['Comum', 'Incomum', 'Rara', 'Épica', 'Lendária', 'Super-rara'][i]}</option>`).join('')}</select><div class="skPg"><button type="button" class="p" aria-label="Página anterior">${PREV}</button><span class="notr"></span><button type="button" class="n" aria-label="Próxima página">${NEXT}</button></div></div><div class="skGrid" role="radiogroup" aria-label="Skins de arma"></div></div>
<div class="skP"><div class="skBig"></div><div class="skInf"><h2></h2><p class="ln"><b class="rar"></b><span class="st"></span></p><p class="ds" aria-live="polite"></p><button type="button" class="skDo"></button><div class="rw"><button type="button" class="see">Ver na arma</button><button type="button" class="fav"></button></div><button type="button" class="hol" role="switch"><i></i><span>Holografia</span></button><p class="nt">Muda só a pintura. Dano e precisão não mudam.</p></div></div></div>`;
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => setF(b.dataset.f)); $(el, 'select').onchange = e => setF(e.target.value || 'all'); $(el, '.skPg .p').onclick = () => go(-1); $(el, '.skPg .n').onclick = () => go(1);
    const g = $(el, '.skGrid'); g.onclick = e => { const b = e.target.closest('.skT'); if (!b) return; const same = sel === b.dataset.k; choose(b.dataset.k, true); if (same || getComputedStyle($(el, '.skP')).display === 'none') open('carta'); };
    g.onkeydown = e => { const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length, m = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]; if (!m) return; e.preventDefault(); const v = shown(), i = v.findIndex(s => s.code === sel) + m; if (v[i]) choose(v[i].code, true); };
    const big = $(el, '.skBig'); let dn = 0; big.onpointerdown = e => { dn = e.clientX; }; big.onclick = e => { if (Math.abs(e.clientX - dn) < 8) open('carta'); };
    $(el, '.see').onclick = () => open('arma'); const h = $(el, '.hol'); const sw = () => h.setAttribute('aria-checked', fx()); sw(); h.disabled = reduce.matches; h.onclick = () => { put(KEY_FX, fx() ? '0' : '1'); sw(); panel(); };
    grid(); panel(); if (dlg?.open) { $(big, '*')?.remove(); zoom(mode === 'arma'); }
  }
  function setF(f) { filter = f; const v = shown(); if (v.length && !v.some(s => s.code === sel)) sel = v[0].code; page = 0; fit(); grid(); if (v.length) panel(); else $(box, '.skBig').replaceChildren(); }
  // abre a aba já na carta pedida (marcos do passe)
  function focus(code) { sel = code; filter = 'all'; opened = true; }
  window.SKINSUI = { draw, fx, focus };
})();
