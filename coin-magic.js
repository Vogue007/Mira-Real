// Magia das moedas NX: ao pegar um prêmio da Temporada, as moedas azuis saem da carta, giram num redemoinho e viram pó de luz.
// Só desenha, por cima da tela e sem fundo: não segura toques, não muda saldo e dura 5 segundos.
(function () {
  const LIFE = 5, TAU = Math.PI * 2, FR = 24, CELL = 144;
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, ramp = (a, b, t) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, rnd = (a, b) => a + Math.random() * (b - a);
  const quiet = matchMedia('(prefers-reduced-motion:reduce)');
  let sheet = null, art = null, cv = null, ctx = null, W = 0, H = 0, D = 1, show = null, raf = 0;

  const load = () => { if (!sheet) { sheet = new Image(); sheet.src = 'assets/temporada/giro.webp'; } return sheet; };
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  // luzes prontas uma vez só: desenhar imagem é muito mais leve no celular do que sombra ou degradê por quadro
  function prepare() {
    const glow = (...stops) => canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); stops.forEach(([o, c]) => r.addColorStop(o, c)); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    art = {
      blue: glow([0, 'rgba(150,240,255,.95)'], [.25, 'rgba(40,190,255,.5)'], [.6, 'rgba(20,110,255,.14)'], [1, 'rgba(0,60,255,0)']),
      violet: glow([0, 'rgba(226,214,255,.95)'], [.25, 'rgba(140,110,255,.5)'], [.6, 'rgba(90,60,255,.13)'], [1, 'rgba(60,0,255,0)']),
      star: canvas(64, 64, g => { g.translate(32, 32); const r = g.createRadialGradient(0, 0, 0, 0, 0, 30); r.addColorStop(0, '#fff'); r.addColorStop(.3, 'rgba(170,240,255,.9)'); r.addColorStop(1, 'rgba(60,170,255,0)'); g.fillStyle = r; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8, q = i % 2 ? 3.2 : 30; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }),
      // círculo mágico: anéis, estrela e runas inventadas
      ring: canvas(512, 512, g => { g.translate(256, 256); g.strokeStyle = '#7fe9ff'; g.lineJoin = 'round'; g.shadowColor = '#18aaff'; g.shadowBlur = 14;
        for (const [r, w] of [[236, 4], [186, 2.5], [110, 2.5]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
        g.lineWidth = 2.5; for (let k = 0; k < 2; k++) { g.beginPath(); for (let i = 0; i < 4; i++) { const a = k * TAU / 8 + i * TAU / 4; g.lineTo(Math.cos(a) * 186, Math.sin(a) * 186); } g.closePath(); g.stroke(); }
        g.lineWidth = 3.5; for (let i = 0; i < 20; i++) { g.save(); g.rotate(i * TAU / 20); g.translate(0, -211); g.beginPath(); const v = n => (i * 7 + n * 5) % 3 - 1; g.moveTo(-6, 11); g.lineTo(-6 + v(1) * 2, -11); g.lineTo(6, v(2) * 8); g.lineTo(v(3) * 6, 11); if (i % 3) { g.moveTo(-8, 0); g.lineTo(8, v(4) * 5); } g.stroke(); g.restore(); } }),
    };
  }

  function make(from, text, value) {
    const weak = (typeof NH_LITE === 'number' ? NH_LITE : 0) > 0, n = Math.round(Math.min(34, 12 + value) * (weak ? .6 : 1)), many = weak ? .45 : 1;
    return { from, text, weak, t0: 0,
      coins: Array.from({ length: n }, (_, i) => ({ go: .3 + i / n * .75, a: i * 2.39996, r: rnd(.55, 1), y: (i + .5) / n * 2 - 1, w: rnd(.9, 1.25), s: rnd(.82, 1.18), spin: rnd(1.1, 1.9) * (i % 2 ? 1 : -1), f: Math.random(), tilt: rnd(-.5, .5), up: rnd(.16, .42), side: rnd(-.2, .2), end: 3.4 + i / n * .45 })),
      dust: Array.from({ length: Math.round(110 * many) }, (_, i) => ({ k: Math.random(), arm: i % 3, j: rnd(-.07, .07), s: rnd(.5, 1.4), b: Math.random() * TAU, v: i % 4 === 0 })),
      spark: Array.from({ length: Math.round(46 * many) }, (_, i) => ({ a: Math.random() * TAU, d: rnd(.25, 1), s: rnd(.5, 1.5), b: Math.random() * TAU, v: i % 3 === 0 })),
      star: Array.from({ length: Math.round(90 * many) }, (_, i) => ({ a: Math.random() * TAU, d: Math.pow(Math.random(), .6), s: rnd(.5, 1.7), g: rnd(.05, .22), b: Math.random() * TAU, v: i % 3 === 0 })) };
  }

  // tudo é função do tempo: se o celular pular quadros, a magia continua no lugar certo
  function draw(t, b) {
    const U = Math.min(H, W * .8), cx = W / 2, cy = H * .5, R = Math.min(W * .36, U * .62), V = U * .3, [ox, oy] = b.from;
    ctx.setTransform(D, 0, 0, D, 0, 0); ctx.clearRect(0, 0, W, H);
    const img = (im, x, y, s, al, rot = 0) => { if (al <= .01 || s < .5) return; ctx.globalAlpha = Math.min(1, al); if (!rot) return ctx.drawImage(im, x - s / 2, y - s / 2, s, s); ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(im, -s / 2, -s / 2, s, s); ctx.restore(); };
    const light = on => { ctx.globalCompositeOperation = on ? 'lighter' : 'source-over'; };
    const flat = (x, y, s, al, rot, sq) => { if (al <= .01) return; ctx.save(); ctx.globalAlpha = al; ctx.translate(x, y); ctx.scale(1, sq); ctx.rotate(rot); ctx.drawImage(art.ring, -s / 2, -s / 2, s, s); ctx.restore(); };
    const size = U * (W < 700 ? .135 : .125), pull = ramp(3.5, 4.25, t);
    light(true);

    // 1. a carta acende e solta uma onda
    const lit = ramp(0, .25, t) * (1 - ramp(.9, 1.5, t)); img(art.blue, ox, oy, U * .8 * (.6 + .4 * ramp(0, .6, t)), lit * .9); img(art.star, ox, oy, U * .5 * lit, lit, t * 1.2);
    const wave = clamp(t / .9); flat(ox, oy, U * 1.1 * Math.pow(wave, .6), (1 - wave) * .9, t * 2, 1);
    for (const p of b.spark) { const k = clamp(t / 1.5), q = 1 - Math.pow(1 - k, 3), d = p.d * U * .55 * q; img(p.v ? art.violet : art.blue, ox + Math.cos(p.a) * d, oy + Math.sin(p.a) * d + U * .16 * k * k, U * .035 * p.s, (1 - k) * (.65 + .35 * Math.sin(t * 14 + p.b)) * ramp(0, .1, t)); }

    // 2. o círculo mágico abre no meio da tela
    const open = ramp(.5, 1.3, t) * (1 - ramp(4.15, 4.75, t)), rs = R * 2.5 * (.35 + .65 * ramp(.5, 1.4, t)) * (1 - pull * .35);
    flat(cx, cy + V * 1.02, rs, open * .85, t * .7, .3); flat(cx, cy + V * 1.02, rs * .62, open * .6, -t * 1.1, .3);
    img(art.blue, cx, cy, U * 1.5, open * .22 + .3 * pull * open); img(art.violet, cx, cy + V * .6, U * 1.1, open * .18);

    // 3. fitas de pó de luz subindo em espiral
    const ribbon = ramp(.9, 1.7, t) * (1 - ramp(3.9, 4.35, t));
    if (ribbon > 0) for (const p of b.dust) { const k = (p.k + t * .24) % 1, a = p.arm * TAU / 3 + k * 5.4 + t * 1.3, r = R * (1.02 - .3 * k + p.j) * (1 - pull), y = cy + V * (1.05 - 2.3 * k) * (1 - pull) + Math.sin(a) * r * .24; img(p.v ? art.violet : art.blue, cx + Math.cos(a) * r, y, U * .034 * p.s * (1 + .35 * Math.sin(a)), ribbon * Math.sin(k * Math.PI) * (.6 + .4 * Math.sin(t * 9 + p.b))); }

    // 4. as moedas: saltam da carta, entram no redemoinho e são puxadas para o centro
    const place = (c, t) => {
      const fly = ramp(c.go, c.go + 1.15, t), a = c.a + t * 1.55 * c.w + pullAt(c, t) * 3.2, in_ = 1 - Math.pow(pullAt(c, t), 1.4), r = R * c.r * in_, z = Math.sin(a);
      const x = cx + Math.cos(a) * r, y = cy + (V * .78 * c.y + Math.sin(t * 2.1 + c.a) * V * .1) * in_ + z * r * .24, arc = Math.sin(fly * Math.PI);
      return [mix(ox, x, fly) + arc * c.side * W * .5, mix(oy, y, fly) - arc * c.up * U, mix(.45, 1 + .3 * z * in_, fly) * (1 - .55 * pullAt(c, t)), z * fly, t < c.go || t > c.end + .55 ? 0 : ramp(c.go, c.go + .12, t) * (1 - ramp(c.end + .4, c.end + .55, t))];
    }, pullAt = (c, t) => { const k = clamp((t - c.end) / .5); return k * k; };
    const live = b.coins.map(c => [c, place(c, t)]).filter(p => p[1][4] > 0).sort((a, b) => a[1][3] - b[1][3]);
    const coin = ([c, [x, y, s, z, al]]) => {
      const S = size * c.s * s; light(true);
      for (let i = b.weak ? 2 : 5; i > 0; i--) { const q = place(c, t - i * .045); if (q[4]) img(art.blue, q[0], q[1], S * (1.05 - i * .13), al * (.34 - i * .05)); }
      img(art.blue, x, y, S * 2, al * .5); light(false);
      const f = Math.floor((((c.f + t * c.spin) % 1 + 1) % 1) * FR), rot = c.tilt + Math.sin(t * 1.7 + c.a) * .2;
      if (sheet.naturalWidth) { ctx.save(); ctx.globalAlpha = al; ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(sheet, f % 6 * CELL, (f / 6 | 0) * CELL, CELL, CELL, -S / 2, -S / 2, S, S); ctx.restore(); }
      const tw = Math.pow(Math.max(0, Math.sin(t * 5 + c.a * 3)), 12); if (tw > .05) { light(true); img(art.star, x + S * .22, y - S * .24, S * .85 * tw, al * tw); }
    };
    light(false); live.filter(p => p[1][3] < 0).forEach(coin);

    // 5. o prêmio, no centro; as moedas da frente passam por cima dele
    const pop = ramp(1.1, 1.45, t), hit = ramp(4.1, 4.25, t) * (1 - ramp(4.25, 4.6, t)), out = 1 - ramp(4.6, 4.95, t);
    words(b.text, cx, cy, U * .2 * (pop + .18 * Math.sin(pop * Math.PI)) * (1 + .22 * hit) * (1 + .02 * Math.sin(t * 3)), pop * out);
    live.filter(p => p[1][3] >= 0).forEach(coin);

    // 6. clarão e pó de estrelas que some até a tela ficar limpa
    light(true); const fl = ramp(4.0, 4.22, t) * (1 - ramp(4.22, 4.7, t)); img(art.blue, cx, cy, U * 2 * (.5 + .5 * fl), fl * .7); img(art.star, cx, cy, U * .8 * fl, fl * .5, .4);
    const k = clamp((t - 4.18) / .8); if (k > 0) { const q = 1 - Math.pow(1 - k, 3); flat(cx, cy, U * 2 * q, (1 - k) * .4, t, 1);
      for (const p of b.star) { const d = p.d * U * .95 * q; img(p.v ? art.violet : p.s > 1.2 ? art.star : art.blue, cx + Math.cos(p.a) * d * 1.35, cy + Math.sin(p.a) * d * .8 + p.g * U * k * k, U * .07 * p.s, Math.sqrt(1 - k) * (.7 + .3 * Math.sin(t * 18 + p.b)), p.b); } }
    light(false); ctx.globalAlpha = 1;
  }
  function words(text, x, y, px, al) {
    if (al <= .01 || px < 4) return;
    ctx.globalAlpha = al; ctx.font = `italic 700 ${px}px BC,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = px * .2; ctx.strokeStyle = 'rgba(3,14,34,.82)'; ctx.strokeText(text, x, y);
    const g = ctx.createLinearGradient(0, y - px * .45, 0, y + px * .4); g.addColorStop(0, '#fff'); g.addColorStop(.45, '#a5f1ff'); g.addColorStop(1, '#21b4ff'); ctx.fillStyle = g; ctx.fillText(text, x, y);
  }
  // quem pediu menos movimento no aparelho vê só o prêmio, parado, por um instante
  function calm(t, b) { ctx.setTransform(D, 0, 0, D, 0, 0); ctx.clearRect(0, 0, W, H); const al = ramp(0, .3, t) * (1 - ramp(1.7, 2, t)), U = Math.min(H, W * .8); ctx.globalAlpha = al * .5; ctx.drawImage(art.blue, W / 2 - U / 2, H / 2 - U / 2, U, U); words(b.text, W / 2, H / 2, U * .2, al); ctx.globalAlpha = 1; }

  function fit() { if (!cv) return; W = innerWidth; H = innerHeight; D = Math.min(show && show.weak ? 1.25 : 2, devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D); }
  function stop() { cancelAnimationFrame(raf); raf = 0; show = null; removeEventListener('resize', fit); if (cv) cv.remove(); cv = ctx = null; }
  function tick(now) {
    raf = 0; if (!show) return; if (!show.t0) show.t0 = now;
    const t = (now - show.t0) / 1000, prog = document.getElementById('prog');
    if (t >= (show.calm ? 2 : LIFE) || prog && !prog.classList.contains('on')) return stop(); // saiu da Temporada: acabou a magia
    (show.calm ? calm : draw)(t, show); raf = requestAnimationFrame(tick);
  }
  // el: a carta tocada (medida antes de a tela se redesenhar); value: quantos NX o servidor entregou
  function at(el) { const r = el && el.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : [innerWidth / 2, innerHeight / 2]; }
  async function play(from, text, value) {
    stop(); if (!(value > 0)) return; if (!art) prepare();
    const b = show = make(from, text, Number(value)); b.calm = quiet.matches;
    try { await Promise.race([Promise.all([load().decode(), document.fonts.load('italic 700 40px BC', text)]), new Promise(r => setTimeout(r, 1200))]); } catch (e) { /* sem a imagem, ficam as luzes e o valor */ }
    if (show !== b) return; // outro prêmio foi pego nesse meio tempo
    cv = document.createElement('canvas'); cv.id = 'coinMagic'; cv.setAttribute('aria-hidden', 'true'); ctx = cv.getContext('2d'); document.body.append(cv); fit(); addEventListener('resize', fit); raf = requestAnimationFrame(tick);
  }
  window.COINMAGIC = { play, at, stop, load, LIFE };
})();
