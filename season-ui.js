// Temporada: telas Ranking, Missões e Passe. Só desenha o que o servidor respondeu.
// Receber prêmio, comprar o passe e entrar em torneio continuam no index.html; aqui nada mexe em saldo.
(function () {
  const P = 'assets/temporada/', $ = (r, s) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const loc = () => window.NHI18N ? NHI18N.locale : 'pt-BR';
  const int = v => Number(v || 0).toLocaleString(loc()), nx = v => Number(v || 0).toLocaleString(loc(), { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const I = (d, c = '') => `<svg class="${c}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const CLOCK = I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>'), GO = I('<path d="m9 6 6 6-6 6"/>'), BACK = I('<path d="m15 6-6 6 6 6"/>'), OK = I('<path d="m5 12 5 5L20 6"/>'), LOCK = I('<rect width="14" height="10" x="5" y="11" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    CROWN = I('<path d="m3 7 4 4 5-7 5 7 4-4-2 10H5L3 7ZM6 21h12"/>'), INFO = I('<circle cx="12" cy="12" r="9"/><path d="M12 16v-5m0-3v.01"/>'), PIN = I('<path d="M12 22s8-7.5 8-13a8 8 0 1 0-16 0c0 5.5 8 13 8 13Z"/><circle cx="12" cy="9" r="3"/>');
  const reduce = matchMedia('(prefers-reduced-motion:reduce)');
  const still = () => reduce.matches || !(window.SKINSUI && SKINSUI.fx()); // a chave "Holografia" da aba Skins vale aqui também
  const bar = (v, max, name) => `<div class="tmBar" role="progressbar" aria-label="${name}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${v}"><i style="transform:scaleX(${max > 0 ? Math.max(0, Math.min(1, v / max)) : 0})"></i></div>`;
  // no servidor o dia vira à 0h UTC e a semana na segunda, 0h UTC; aqui aparecem no relógio de quem joga (em Brasília, 21:00 e domingo, 21:00)
  const DAY = 864e5, next = (every, from = 0) => new Date(Math.ceil((Date.now() + 1 - from) / every) * every + from);
  const hour = d => d.toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
  const reset = () => `<span class="notr">${hour(next(DAY))}</span>`;
  const weekly = () => { const d = next(7 * DAY, 4 * DAY); return `<span>Reinicia toda semana:</span> <span class="notr">${d.toLocaleDateString(loc(), { weekday: 'long' })}, ${hour(d)}</span>`; }; // 05/01/1970 foi segunda
  const notice = (h, body, art = 'cup') => `<div class="tmEmpty">${art === 'pin' ? PIN : `<img src="${P + art}.webp" alt="">`}<h2>${h}</h2>${body}</div>`;
  const loading = tab => `<div class="tmLoad ${tab}" role="status"><span>Carregando…</span><i></i><i></i><i></i></div>`;

  // brilho e inclinação das cartas: acompanham o dedo ou o mouse; o navegador só redesenha a carta tocada
  function tilt(box) {
    box.querySelectorAll('.tmHolo').forEach(c => {
      let r = 0; const set = (x, y) => { c.style.setProperty('--x', x.toFixed(3)); c.style.setProperty('--y', y.toFixed(3)); };
      c.addEventListener('pointermove', e => { if (r || still()) return; r = requestAnimationFrame(() => { r = 0; const b = c.getBoundingClientRect(); c.classList.add('on'); set((e.clientX - b.left) / b.width * 2 - 1, (e.clientY - b.top) / b.height * 2 - 1); }); });
      for (const t of ['pointerleave', 'pointercancel']) c.addEventListener(t, () => { cancelAnimationFrame(r); r = 0; c.classList.remove('on'); set(0, 0); });
    });
    box.classList.toggle('still', still());
  }

  /* ---------- Ranking ---------- */
  const METAL = { 1: 'Ouro', 2: 'Prata', 3: 'Bronze' };
  // d: resposta de leaderboard; X: { scope, char, photo }
  function rank(box, d, X) {
    const rows = d.rows || [], city = X.scope === 'city', mine = d.me || rows.find(r => r.me), top = rows.slice(0, 3), rest = rows.slice(3), lead = rows[0];
    const seg = `<div class="tmSeg" role="group" aria-label="Ranking da semana"><button type="button" data-s="br" aria-pressed="${!city}">Brasil</button><button type="button" data-s="city" aria-pressed="${city}">Minha cidade</button></div>`;
    const head = `<div class="tmHd"><h2>Ranking semanal${city && d.city ? ` <small class="notr">${esc(d.city)}</small>` : ''}</h2>${seg}</div>`, foot = `<p class="tmFt">${CLOCK}<span>${weekly()}</span></p>`;
    if (city && !d.city) { box.innerHTML = head + `<div class="tmFill">${notice('Minha cidade', '<p>Coloque sua cidade no perfil (Editar) para ver o ranking dela.</p><div class="tmActs"><button type="button" class="tmBtn hot" data-a="city">Editar perfil</button><button type="button" class="tmBtn" data-s="br">Voltar ao Brasil</button></div>', 'pin')}</div>` + foot; return; }
    // o operador e a foto só são conhecidos neste aparelho: os outros aparecem com a silhueta e a inicial
    const card = p => { const m = Math.min(3, p.pos), n = Array.from(p.nick || 'Jogador');
      return `<article class="tmCard tmHolo m${m}${p.me ? ' me' : ''}"><div class="in"><img class="pic" src="${P}${p.me ? X.char : 'n' + m}.webp" alt="" draggable="false">${p.me ? '' : `<span class="ini notr" aria-hidden="true">${esc(n[0].toUpperCase())}</span>`}<i class="sh"></i><i class="foil"></i>
<b class="no notr">${String(p.pos).padStart(2, '0')}</b>${p.me ? '<span class="you">Você</span>' : p.pos === 1 ? CROWN : ''}<div class="tx"><small>${METAL[m]}</small><h3 class="notr" style="--k:${Math.max(.42, Math.min(1, 7 / n.length)).toFixed(2)}">${p.me && X.photo ? `<span class="ph" style="background-image:url('${esc(X.photo)}')"></span>` : ''}<span>${esc(p.nick || 'Jogador')}</span></h3><p><b class="notr">${int(p.pts)}</b> <span>pontos</span></p></div></div></article>`; };
    let gap = '';
    if (mine && lead) {
      const first = mine.pos === 1, other = first ? rows.find(r => !r.me) : lead, diff = other ? Math.abs(other.pts - mine.pts) : 0, max = other ? Math.max(other.pts, mine.pts) : mine.pts;
      gap = other ? `<div class="gap"><p><span>${!diff ? 'Empate em pontos' : first ? 'Vantagem para o segundo' : 'Distância para o líder'}</span><b><span class="notr">${int(diff)}</span> <span>pts</span></b></p>${bar(first ? other.pts : mine.pts, max, first ? 'Vantagem para o segundo' : 'Distância para o líder')}<p class="who"><span><span>Você</span> · <span class="notr">${int(mine.pts)}</span></span><span class="notr">${esc(other.nick)} · ${int(other.pts)}</span></p></div>`
        : '<div class="gap"><p><span>Você lidera sozinho nesta semana.</span></p></div>';
    }
    const me = `<section class="tmMe"><small>Sua posição</small><img class="cup" src="${P}cup.webp" alt="">${mine ? `<p class="pos"><strong class="notr">${mine.pos}º</strong><b><span class="notr">${int(mine.pts)}</span> <span>pontos</span></b></p>${gap}` : '<p class="none">Você ainda não pontuou nesta semana.</p>'}<button type="button" class="tmBtn" data-a="how">Como pontuar</button></section>`;
    const list = rest.length ? `<section class="tmList"><h2>Classificação</h2><ol>${rest.map(p => `<li class="${p.me ? 'me' : ''}"><em class="notr">${p.pos}</em><span class="av notr" style="background:${/^#[0-9a-f]{3,8}$/i.test(p.color) ? p.color : '#8fa0b8'}">${esc(Array.from(p.nick || 'J')[0].toUpperCase())}</span><span class="nk notr">${esc(p.nick || 'Jogador')}</span>${p.me ? '<i class="you">Você</i>' : ''}<small class="notr">${esc(p.city || '')}</small><b class="notr">${int(p.pts)}</b></li>`).join('')}</ol></section>` : '';
    box.innerHTML = head + `<div class="tmRank c${top.length}${rest.length ? ' more' : ''}">${top.length ? `<div class="tmPod">${top.map(card).join('')}</div>` : notice('Ninguém no pódio ainda', '<p>Ninguém pontuou ainda esta semana. Jogue uma partida online e seja o primeiro.</p>')}${me}</div>${list}` + foot;
    tilt(box);
  }

  /* ---------- Missões ---------- */
  // a arte segue o objetivo, nunca a posição na lista
  const MART = [[/^share/, 'm0', 'Compartilhe um clipe de uma partida do NEEWHONOR.'], [/^play/, 'm1', 'Vale terminar a partida online. Não é preciso vencer.'], [/^win/, 'm2', 'Conta cada vitória em partida online.'], [/^snipe/, 'm3', 'Conta cada adversário derrubado com o rifle em partida online.'], [/^kill/, 'm4', 'Conta cada adversário derrubado em partida online.']];
  const mart = id => MART.find(a => a[0].test(id)) || [0, 'm1', ''];
  const coin = v => `<b class="nxv"><img src="${P}nx.webp" alt=""><span class="notr">+${nx(v)} NX</span></b>`;
  const mst = x => x.claimed ? ['ok', 'Prêmio recebido'] : x.prog >= x.goal ? ['go', 'Concluída'] : ['', 'Em andamento'];
  function miss(box, m, tourn) {
    const done = m.filter(x => x.prog >= x.goal).length, sum = m.reduce((a, x) => a + Number(x.reward || 0), 0);
    box.innerHTML = `<div class="tmHd ms"><h2>Missões de hoje</h2><p class="n"><span class="notr">${done} / ${m.length}</span> <span>concluídas</span></p><p class="rn">${CLOCK}<span><span>Renovam às</span> ${reset()}</span></p></div><div class="tmMs">` + m.map((x, i) => { const [c, t] = mst(x);
      return `<article class="tmM tmHolo ${c}"><div class="in"><img class="pic" src="${P + mart(x.id)[1]}.webp" alt="" draggable="false"><i class="foil"></i><b class="no notr">${String(i + 1).padStart(2, '0')}</b><h3><button type="button" data-i="${i}"><span>${esc(x.txt)}</span>${GO}</button></h3><div class="pr">${bar(x.prog, x.goal, 'Progresso')}<span class="notr">${x.prog} / ${x.goal}</span></div><div class="st">${c === 'go' ? `<button type="button" class="tmBtn hot" data-m="${esc(x.id)}">Pegar prêmio</button>` : `<p>${c ? OK : '<i></i>'}<span>${t}</span></p>`}${coin(x.reward)}</div></div></article>`; }).join('')
      + `</div>${tourn}<p class="tmFt two"><span>Use NX para obter munição e skins.</span><b><span>Total diário:</span> <span class="notr">${nx(sum)} NX</span></b></p>`;
    box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const x = m[+b.dataset.i], a = mart(x.id);
      sheet(x.txt, `<img class="wide" src="${P + a[1]}.webp" alt="">${row('Progresso', `<span class="notr">${x.prog} / ${x.goal}</span>`)}${row('Situação', mst(x)[1])}${row('Recompensa', `<span class="notr">+${nx(x.reward)} NX</span>`, 'ice')}${a[2] ? `<p>${a[2]}</p>` : ''}<p>Pegue o prêmio antes da renovação.</p>`); });
    tilt(box);
  }
  const tournEmpty = () => `<section class="tmTr"><img src="${P}cup.webp" alt=""><h2>Torneios</h2><p>Nenhum torneio agendado.</p></section>`;
  const tournBox = body => `<section class="tmTr has"><div class="hd"><img src="${P}cup.webp" alt=""><h2>Torneios</h2></div>${body}</section>`;

  /* ---------- Passe ---------- */
  const skin = code => (window.NHSKINS || []).find(k => k.code === code);
  const prize = r => { const s = r.skin && skin(r.skin); return r.skin ? `<img src="assets/skins/${s ? s.num : '01'}_s.webp" class="gun" alt=""><b>${s ? s.name : 'Skin'}</b>` : `<img src="${P + (r.promo > 5 ? 'stack' : 'nx')}.webp" alt=""><b class="notr">+${nx(r.promo)} NX</b>`; };
  let at = null; // nível que está na ponta esquerda da trilha
  function pass(box, d, X) {
    const top = d.level >= d.max, xp = d.xp - d.level * d.per, left = d.per - xp, stones = d.levels.filter(l => l.premium.skin || l.free.skin), next = stones.find(l => l.level > d.level), nr = next && (next.premium.skin ? next.premium : next.free).skin, nsk = nr && skin(nr);
    const day = new Date(d.ends + 'T12:00').toLocaleDateString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric' });
    // cada prêmio diz o próprio estado; só o que já pode ser recebido é um botão de receber
    const cell = (l, tr) => { const r = l[tr], got = l[tr + '_claimed'], prem = tr === 'premium' && !d.premium, can = l.level <= d.level && !got && !prem;
      const st = got ? OK + '<span>Recebido</span>' : can ? '<span>Pegar</span>' : LOCK + (prem ? '<span>Premium</span>' : `<span>Nível <span class="notr">${l.level}</span></span>`), cls = `cel ${tr}${got ? ' got' : can ? ' can' : ''}${r.skin ? ' big' : ''}`;
      return can ? `<button type="button" class="${cls}" data-l="${l.level}" data-tr="${tr}">${prize(r)}<small>${st}</small></button>` : r.skin ? `<button type="button" class="${cls}" data-a="stones">${prize(r)}<small>${st}</small></button>` : `<div class="${cls}">${prize(r)}<small>${st}</small></div>`; };
    const cols = d.levels.map(l => `<div class="col${l.level <= d.level ? ' ok' : ''}${l.level === d.level + 1 ? ' nxt' : ''}" role="group" aria-label="Nível ${l.level}"><b><span class="notr">${l.level}</span>${l.level === d.level + 1 ? ' · <span>Próximo</span>' : ''}</b>${cell(l, 'free')}${cell(l, 'premium')}</div>`).join('');
    box.innerHTML = `<section class="tmPass"><img class="tk" src="${P}ticket.webp" alt=""><div class="nm"><h2>Passe de batalha</h2><p><span>Até</span> <span class="notr">${day}</span></p></div>
<div class="lv"><p><strong><span>Nível</span> <span class="notr">${d.level} / ${d.max}</span></strong>${top ? '' : `<b class="notr">${int(xp)} / ${int(d.per)} XP</b>`}</p>${bar(top ? 1 : xp, top ? 1 : d.per, 'Nível do passe')}<p class="ms">${top ? '<span>Passe completo. Nível máximo alcançado.</span>' : `<span>Faltam</span> <span class="notr">${int(left)}</span> <span>XP para o nível</span> <span class="notr">${d.level + 1}</span>`}</p></div>
${d.premium ? `<p class="own">${CROWN}<span>Passe premium ativo</span></p>` : `<button type="button" id="bPassBuy" class="tmBtn hot"><span>Ver premium</span> · <span class="notr">${X.nc(d.price)} NC</span></button>`}</section>
<div class="tmRw"><h2>Recompensas</h2>${next ? `<button type="button" class="nxs" data-a="stones"><span>Próxima skin:</span> <span>${nsk ? nsk.name : 'Skin'}</span> · <span>Nível</span> <span class="notr">${next.level}</span>${GO}</button>` : ''}<div class="pgr"><span class="notr" aria-live="polite"></span><button type="button" class="pv" aria-label="Níveis anteriores">${BACK}</button><button type="button" class="nx" aria-label="Próximos níveis">${GO}</button></div></div>
<div class="tmTrk"><div class="lanes" aria-hidden="true"><span>Grátis</span><span class="g">${CROWN}Premium</span></div><div class="trk" tabindex="0" role="group" aria-label="Prêmios do passe">${cols}</div></div>
<div class="tmEnd"><p class="tmFt">${INFO}<span>Os pontos das partidas online também valem XP.</span></p>${stones.length ? '<button type="button" class="tmBtn" data-a="stones">Ver marcos do passe</button>' : ''}</div>`;
    const trk = $(box, '.trk'), all = [...trk.children], pgr = $(box, '.pgr'), pv = $(pgr, '.pv'), nb = $(pgr, '.nx'), step = () => all[1] ? all[1].offsetLeft - all[0].offsetLeft : 1, seen = () => Math.max(1, Math.round(trk.clientWidth / step()));
    const mark = () => { const i = Math.round(trk.scrollLeft / step()), n = seen(); at = i + 1; $(pgr, 'span').textContent = `${i + 1}–${Math.min(all.length, i + n)}`; pv.disabled = i <= 0; nb.disabled = i + n >= all.length; };
    const jump = (l, smooth) => trk.scrollTo({ left: (l - 1) * step(), behavior: smooth && !reduce.matches ? 'smooth' : 'instant' });
    const go = k => { jump(Math.max(1, Math.min(all.length - seen() + 1, at + k * seen())), true); };
    if (at == null) at = Math.max(1, Math.min(all.length, d.level + 1) - Math.floor((seen() - 1) / 2)); // o próximo nível fica no meio
    jump(at); mark(); trk.onscroll = mark; pv.onclick = () => go(-1); nb.onclick = () => go(1);
    let w = trk.clientWidth; new ResizeObserver((_, o) => { if (!trk.isConnected) return o.disconnect(); if (Math.abs(trk.clientWidth - w) > 4 && trk.clientWidth) { w = trk.clientWidth; jump(at); mark(); } }).observe(trk);
    box.querySelectorAll('[data-a=stones]').forEach(b => b.onclick = () => milestones(d, stones, X));
    box.classList.toggle('still', still());
  }
  // marcos: as cartas holográficas da aba Skins, com o código real de cada uma
  function milestones(d, stones, X) {
    const L = stones.flatMap(l => ['free', 'premium'].filter(t => l[t].skin).map(t => ({ level: l.level, code: l[t].skin, got: l[t + '_claimed'], tr: t }))), dlg = sheet('Skins do passe', `<p>O passe premium libera estas skins nos níveis indicados. A pintura não muda o dano nem a precisão.</p><div class="cds">${L.map(s => { const k = skin(s.code); return `<div><button type="button" data-k="${esc(s.code)}" aria-label="${k ? k.name : 'Skin'}, nível ${s.level}. Abrir carta"><span class="cd"><img src="assets/skins/${k ? k.num : '01'}.webp" alt=""></span></button><b><span>Nível</span> <span class="notr">${s.level}</span></b><small>${s.got ? 'Recebido' : s.level <= d.level ? (d.premium || s.tr === 'free' ? 'Liberada na trilha' : 'Requer o premium') : 'Bloqueada'}</small></div>`; }).join('')}</div>`, 'wideD');
    dlg.querySelectorAll('[data-k]').forEach(b => { const k = skin(b.dataset.k), h = $(b, '.cd'); b.onclick = () => { dlg.close(); X.openSkin(b.dataset.k); };
      if (!k || still() || !window.HOLO) return; const f = 'assets/skins/' + k.num, o = document.createElement('span'); o.className = 'hl'; h.append(o);
      const C = HOLO.card(o, { subject: f + '_s.webp', background: f + '_b.webp', line: f + '_l.webp', frame: f + '_t.webp', accent: k.cor, finish: k.finish, scale: 1, depth: .38, bgDepth: -.3, foil: .7 }); if (C.wrap.classList.contains('flat')) o.remove(); });
  }

  /* ---------- janela de detalhes ---------- */
  let dlg = null; const row = (a, b, c = '') => `<div class="rw ${c}"><span>${a}</span><b>${b}</b></div>`;
  function sheet(title, html, cls = '') {
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'tmDlg'; dlg.setAttribute('aria-labelledby', 'tmDlgT'); dlg.innerHTML = `<h2 id="tmDlgT"></h2><button type="button" class="x" aria-label="Fechar">${I('<path d="m6 6 12 12M18 6 6 18"/>')}</button><div class="bd"></div>`; (document.getElementById('nhLayer') || document.body).append(dlg);
      $(dlg, '.x').onclick = () => dlg.close(); dlg.addEventListener('click', e => { if (e.target === dlg) { const b = dlg.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dlg.close(); } }); dlg.addEventListener('close', () => $(dlg, '.bd').replaceChildren()); }
    dlg.className = cls; $(dlg, 'h2').textContent = title; $(dlg, '.bd').innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; return dlg;
  }
  const how = () => sheet('Como pontuar', row('Partida online', '<span class="notr">+5</span> <span>pontos</span>') + row('Vitória', '<span class="notr">+30</span> <span>pontos</span>') + row('Cada abate', '<span class="notr">+10</span> <span>pontos</span>') + '<p>' + weekly() + '</p><p>Os mesmos pontos valem como XP no passe.</p>');
  const about = () => sheet('Sobre a temporada', row('NX', 'Munição e skins', 'ice') + row('XP', 'Progresso no passe') + row('NC', 'Moeda da carteira') + '<p>Jogue partidas online para subir no ranking, cumprir as missões do dia e avançar no passe.</p><p>NX não é NC: não pode ser sacado nem usado em desafios.</p>');
  window.SEASONUI = { rank, miss, pass, how, about, notice, loading, tournEmpty, tournBox, recenter() { at = null; } };
})();
