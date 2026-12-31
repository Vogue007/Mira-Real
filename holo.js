// Cartões holográficos (estilo RuiC-card-skill, github.com/HRuiCcc/RuiC-card-skill).
// Partes adaptadas: Copyright (c) 2026 HRuiCcc, licença MIT (texto completo em licenses/RuiC-card-skill.txt).
// Cada cartão tem camadas em profundidades diferentes (fundo, personagem, traço brilhante, moldura/texto)
// e uma película de arco-íris cuja cor muda com o ângulo de visão, não com o tempo.
// Um único contexto WebGL desenha todos os cartões e copia cada um para o seu próprio <canvas>.
(function () {
  const VS = 'attribute vec2 p;varying vec2 vUv;void main(){vUv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;varying vec2 vUv;
uniform float uTime,uFoil,uScale,uDepth,uBgDepth,uFinish,uHasLine,uLift,uSel,uFx;uniform vec3 uView,uAcc;
uniform sampler2D tSubject,tBackground,tText,tLine;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float inside(vec2 p){return step(0.,p.x)*step(0.,p.y)*step(p.x,1.)*step(p.y,1.);}
vec2 parallax(vec2 uv,float d){return uv+vec2(-uView.x,uView.y)/max(abs(uView.z),.4)*d*.10;}
vec3 spectrum(float ph){return .66+.25*cos(6.28318*(ph+vec3(0.,.33,.67)));}
vec3 film(vec2 uv){float ph=uv.x*.85+uv.y*.55+uView.x*1.5-uView.y*.9;
  if(uFinish>2.5){float hi=.5+.5*sin(ph*6.28318),gl=.5+.5*cos((ph+.25)*6.28318);return mix(vec3(.72,.5,.2),vec3(1.,.9,.6),hi*.7+gl*.3);}
  vec3 c=spectrum(ph);return mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),step(.5,uFinish)*step(uFinish,1.5));}
float sweep(vec2 uv){return pow(.5+.5*sin((uv.x*.72+uv.y*.45+uView.x*1.2+uView.y*.6)*6.283),10.);}
// efeito das super-raras: 1 = bolhas, 2 = brasas, 3 = pó de ouro e pulso de luz saindo da torre
vec3 extra(vec2 uv,vec2 pv){vec3 o=vec3(0.);
  for(int k=0;k<2;k++){float q=float(k);vec2 g=pv*vec2(7.+q*4.,10.5+q*6.);g.y+=uTime*(uFx>2.5?.22:.55+q*.35);vec2 id=floor(g),f=fract(g)-.5;float h=hash(id+q*31.),h2=hash(id+7.3);
    f.x+=.22*sin(uTime*(.6+h)+h*40.);f+=(vec2(h,h2)-.5)*.45;float d=length(f),on=step(.62,h2),tw=.5+.5*sin(uTime*(1.+h*2.)+h*60.);
    if(uFx<1.5){float r=.07+.13*h;o+=on*vec3(.55,1.,.95)*(smoothstep(.035,0.,abs(d-r))*.5+smoothstep(.05,0.,length(f-vec2(-r,-r)*.45))*.6);}
    else o+=on*(uFx<2.5?mix(vec3(1.,.25,.03),vec3(1.,.8,.35),h):vec3(1.,.8,.4))*smoothstep(.12+.07*h,0.,d)*tw*1.1;}
  if(uFx<1.5){vec2 c=pv*vec2(5.,7.5);float w=sin(c.x*2.+uTime*.8+sin(c.y*1.7+uTime*.5)*1.6)+sin(c.y*2.3-uTime*.6+sin(c.x*1.9)*1.4);o+=vec3(.2,.9,.85)*pow(max(0.,1.-abs(w)),5.)*.22;}
  if(uFx>2.5){vec2 c=(pv-vec2(.505,.147))*vec2(1.,1.5);float r=length(c),t=fract(uTime*.22),w=smoothstep(.05,0.,abs(r-t*1.25));o+=vec3(1.,.72,.25)*(w*(1.-t)*.55+exp(-r*16.)*(.25+.35*pow(1.-t,3.)));}
  return o;}
void main(){vec2 uv=vUv;
  vec2 su=(parallax(uv,uDepth)-.5)*vec2(1.)/uScale+.5+vec2(0.,uLift);
  vec4 s=texture2D(tSubject,clamp(su,0.,1.));s.a*=inside(su);
  vec3 bg=texture2D(tBackground,clamp((parallax(uv,uBgDepth)-.5)*.92+.5,0.,1.)).rgb;
  vec3 col=mix(bg,s.rgb,s.a);
  if(uFinish>2.5)col=col*vec3(1.02,.95,.78)+vec3(.05,.012,0.);
  vec3 foil=film(uv);float am=abs(uFinish-2.)<.05?0.:uFoil;float lum=dot(col,vec3(.2126,.7152,.0722));float band=sweep(uv);
  float gb=uFinish>2.5?1.7:1.;
  col*=1.-am*.21*(1.-foil)*(.2+band*.8);
  col+=foil*am*band*gb*(.09+.16*(1.-lum));
  float e=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
  col=mix(col,foil*.75+.21,(1.-smoothstep(.015,.06,e))*am*(uFinish>2.5?.42:.3));
  vec2 cell=floor(uv*vec2(240.,360.));
  float fl=step(.992,hash(cell))*pow(.5+.5*sin(hash(cell+8.)*30.+uView.x*20.+uTime*.6),10.);
  col+=foil*fl*am*.35;
  float ln=(1.-smoothstep(.06,.25,texture2D(tLine,clamp(su,0.,1.)).r))*uHasLine;
  col+=ln*inside(su)*s.a*(band*.9+.12)*am*.22*mix(foil,uAcc,.4);
  col+=uAcc*uSel*(1.-smoothstep(.0,.035,e))*.6;
  if(uFx>.5){vec3 xf=extra(uv,parallax(uv,.55));col+=xf*smoothstep(.0,.06,e)*(1.-.45*s.a);}
  vec4 t=texture2D(tText,uv);col=mix(col,t.rgb,t.a);
  gl_FragColor=vec4(clamp(col,0.,1.),1.);}`;
  const FIN = { pearl: 0, silver: 1, original: 2, gold: 3 };
  let gl, cv, prog, U = {}, cards = [], raf = 0, last = 0, gyro = null, t0 = performance.now();
  const imgs = {};
  const load = src => imgs[src] || (imgs[src] = new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = no; i.src = src; }));
  function init() {
    if (gl !== undefined) return gl;
    cv = document.createElement('canvas');
    gl = cv.getContext('webgl', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false }) || null;
    if (!gl) return null;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    try { prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); }
    catch (e) { console.warn('[holo]', e); gl = null; return null; }
    gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uTime', 'uFoil', 'uScale', 'uDepth', 'uBgDepth', 'uFinish', 'uHasLine', 'uLift', 'uSel', 'uFx', 'uView', 'uAcc', 'tSubject', 'tBackground', 'tText', 'tLine']) U[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(U.tSubject, 0); gl.uniform1i(U.tBackground, 1); gl.uniform1i(U.tText, 2); gl.uniform1i(U.tLine, 3);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); cards.forEach(c => c.tex = null); });
    cv.addEventListener('webglcontextrestored', () => { gl = undefined; init(); });
    addEventListener('deviceorientation', e => { if (e.beta == null) return; gyro = gyro || { b0: e.beta, g0: e.gamma }; gyro.x = clamp((e.gamma - gyro.g0) / 25, -1, 1); gyro.y = clamp((e.beta - gyro.b0) / 25, -1, 1); gyro.at = performance.now(); });
    document.addEventListener('visibilitychange', kick);
    return gl;
  }
  let fp; const fonts = () => fp || (fp = document.fonts ? Promise.all(['italic 700 20px BC', '700 20px BC'].map(f => document.fonts.load(f))).catch(() => 0) : Promise.resolve());
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function tex(src) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); return t;
  }
  // moldura, nome e número: desenhados sem paralaxe, ficam presos na borda do cartão
  function textLayer(o, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), k = w / 300, acc = o.accent || '#ffca5c', gold = o.finish === 'gold' ? '#ffd77a' : acc;
    x.lineJoin = 'round';
    const g = x.createLinearGradient(0, h * .66, 0, h); g.addColorStop(0, 'rgba(6,10,18,0)'); g.addColorStop(.45, 'rgba(6,10,18,.78)'); g.addColorStop(1, 'rgba(6,10,18,.95)');
    x.fillStyle = g; x.fillRect(0, h * .66, w, h * .34);
    const m = 9 * k, cr = 16 * k;
    x.strokeStyle = gold; x.lineWidth = 3 * k; x.globalAlpha = .95;
    x.beginPath(); x.roundRect(m, m, w - 2 * m, h - 2 * m, cr); x.stroke();
    x.globalAlpha = .45; x.lineWidth = 1.2 * k; x.beginPath(); x.roundRect(m + 6 * k, m + 6 * k, w - 2 * m - 12 * k, h - 2 * m - 12 * k, cr * .7); x.stroke(); x.globalAlpha = 1;
    // cantos em V
    x.fillStyle = gold; for (const [cx, cy, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + sx * 34 * k, cy); x.lineTo(cx + sx * 26 * k, cy + sy * 6 * k); x.lineTo(cx + sx * 6 * k, cy + sy * 6 * k); x.lineTo(cx + sx * 6 * k, cy + sy * 26 * k); x.lineTo(cx, cy + sy * 34 * k); x.closePath(); x.fill(); }
    x.textBaseline = 'alphabetic'; x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = 6 * k;
    const fit = (s, px, maxW, style) => { let f = px; do { x.font = `${style} ${f}px BC, DM, sans-serif`; f -= 2 } while (x.measureText(s).width > maxW && f > 8); };
    if (o.mini) { fit(o.title.toUpperCase(), 62 * k, w - 40 * k, 'italic 700'); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(o.title.toUpperCase(), w / 2, h - 30 * k); return c; }
    x.textAlign = 'left'; x.fillStyle = gold; fit(o.edition || '', 18 * k, 140 * k, '700'); x.fillText(o.edition || '', 24 * k, 40 * k);
    x.textAlign = 'right'; x.fillStyle = 'rgba(255,255,255,.85)'; x.font = `700 ${15 * k}px BC, DM, sans-serif`; x.fillText(o.tag || 'NEEWHONOR', w - 24 * k, 40 * k);
    x.textAlign = 'left'; x.fillStyle = '#fff'; fit(o.title.toUpperCase(), 54 * k, w - 48 * k, 'italic 700'); x.fillText(o.title.toUpperCase(), 24 * k, h - 52 * k);
    x.fillStyle = gold; fit((o.subtitle || '').toUpperCase(), 17 * k, w - 48 * k, '700'); x.fillText((o.subtitle || '').toUpperCase(), 24 * k, h - 28 * k);
    if (o.stars) { x.textAlign = 'right'; x.fillStyle = gold; x.font = `700 ${16 * k}px DM, sans-serif`; x.fillText('★'.repeat(o.stars), w - 24 * k, h - 28 * k); }
    return c;
  }
  // cria um cartão dentro de el. o = {subject, background, line, frame (moldura pronta, no lugar do texto desenhado), fx ('agua' | 'brasa' | 'ouro'), title, subtitle, edition, tag, stars, finish, accent, mini, interactive}
  function card(el, o) {
    el.querySelector(':scope > .holo')?.remove();
    const old = cards.find(c => c.el === el); if (old) drop(old);
    const wrap = document.createElement('div'); wrap.className = 'holo' + (o.mini ? ' mini' : '');
    const inner = document.createElement('div'); inner.className = 'holo-in'; wrap.append(inner);
    const c2 = document.createElement('canvas'); inner.append(c2); el.prepend(wrap);
    const C = { el, wrap, inner, c2, o, tx: 0, ty: 0, x: 0, y: 0, ph: Math.random() * 6, vis: false, sel: !!o.selected, hover: false };
    if (!init()) { wrap.classList.add('flat'); inner.style.backgroundImage = `url(${o.subject}),url(${o.background})`; return C; }
    Promise.all([load(o.subject), load(o.background), o.line ? load(o.line) : null, o.frame ? load(o.frame) : null, o.frame ? 0 : fonts()]).then(([s, b, l, f]) => {
      if (!cards.includes(C) || !gl) return; C.img = { s, b, l, f }; build(C); kick();
    }).catch(e => console.warn('[holo] imagem', e));
    const move = e => { const r = wrap.getBoundingClientRect(); C.tx = clamp(((e.clientX - r.left) / r.width - .5) * 2, -1, 1); C.ty = clamp(((e.clientY - r.top) / r.height - .5) * 2, -1, 1); C.hover = true; C.at = performance.now(); kick(); };
    wrap.addEventListener('pointermove', move); wrap.addEventListener('pointerdown', move);
    wrap.addEventListener('pointerleave', () => { C.hover = false; });
    C.io = new IntersectionObserver(es => { C.vis = es[0].isIntersecting; kick(); }); C.io.observe(wrap);
    cards.push(C); return C;
  }
  function build(C) {
    const r = C.wrap.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(60, Math.round((r.width || 120) * dpr)), h = Math.round(w * 1.5);
    C.c2.width = w; C.c2.height = h; C.ctx = C.c2.getContext('2d'); C.w = w; C.h = h;
    if (C.tex) C.tex.forEach(t => t && gl.deleteTexture(t));
    const tt = C.img.f || textLayer(C.o, Math.min(600, Math.max(300, w)), Math.min(900, Math.max(450, h)));
    C.tex = [tex(C.img.s), tex(C.img.b), tex(tt), C.img.l ? tex(C.img.l) : null];
  }
  function drop(C) { C.io?.disconnect(); if (gl && C.tex) C.tex.forEach(t => t && gl.deleteTexture(t)); cards = cards.filter(x => x !== C); }
  function draw(C, now) {
    if (!C.tex) return;
    if (Math.abs(C.c2.width - Math.round(C.wrap.getBoundingClientRect().width * Math.min(devicePixelRatio || 1, 2))) > 24) build(C);
    const t = (now - t0) / 1000, idle = !C.hover || now - C.at > 2500, g = gyro && now - gyro.at < 1500 ? gyro : null;
    let tx = C.tx, ty = C.ty;
    if (idle) { tx = Math.sin(t * .7 + C.ph) * .55; ty = Math.cos(t * .53 + C.ph) * .35; if (g) { tx = tx * .3 + g.x; ty = ty * .3 + g.y; } }
    C.x += (tx - C.x) * .12; C.y += (ty - C.y) * .12;
    const ry = C.x * 16, rx = -C.y * 12;
    C.inner.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    const vx = Math.sin(ry * Math.PI / 180), vy = Math.sin(rx * Math.PI / 180) * -1, vz = Math.sqrt(Math.max(.05, 1 - vx * vx - vy * vy));
    if (cv.width !== C.w || cv.height !== C.h) { cv.width = C.w; cv.height = C.h; }
    gl.viewport(0, 0, C.w, C.h);
    const o = C.o, acc = hex(o.accent || '#ffca5c');
    gl.uniform1f(U.uTime, t); gl.uniform1f(U.uFoil, o.foil ?? .75); gl.uniform1f(U.uScale, o.scale ?? 1.12); gl.uniform1f(U.uDepth, o.depth ?? .4);
    gl.uniform1f(U.uBgDepth, o.bgDepth ?? -.25); gl.uniform1f(U.uFx, { agua: 1, brasa: 2, ouro: 3 }[o.fx] || 0); gl.uniform1f(U.uFinish, FIN[o.finish] ?? 0); gl.uniform1f(U.uHasLine, C.tex[3] ? 1 : 0); gl.uniform1f(U.uLift, o.lift ?? 0);
    gl.uniform1f(U.uSel, C.sel ? 1 : 0); gl.uniform3f(U.uView, vx * 2.2, vy * 2.2, vz); gl.uniform3f(U.uAcc, acc[0], acc[1], acc[2]);
    C.tex.forEach((tx2, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx2 || C.tex[0]); });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    C.ctx.drawImage(cv, 0, 0);
  }
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  function loop(now) {
    raf = 0; cards = cards.filter(c => c.el.isConnected || (drop(c), false));
    const live = cards.filter(c => c.vis && c.tex && c.wrap.offsetParent);
    if (!live.length || document.hidden || !gl) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (now - last > (reduce ? 200 : 33)) { last = now; live.forEach(c => draw(c, now)); }
    raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf && gl) raf = requestAnimationFrame(loop); }
  function select(C, on) { if (C) { C.sel = !!on; C.wrap.classList.toggle('sel', !!on); kick(); } }
  window.HOLO = { card, select, kick, get ready() { return !!gl && cards.some(c => c.tex); }, get cards() { return cards; } };
})();
