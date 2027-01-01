# Desenhos da NH Ink num só quadro de 5 x 5 (400 px cada). Silhuetas: game-icons.net (CC BY 3.0); mandalas, faixas, sombreado em pontos, letras e composições: NeewHonor.
# Uso: python3 desenhos.py <pasta do pacote @iconify-json/game-icons> <saida.webp>   (precisa de node + playwright para desenhar os SVG)
import sys, json, math, subprocess, tempfile, os, base64, pathlib
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf
P, OUT = sys.argv[1:3]; I = json.load(open(f'{P}/icons.json'))['icons']; RAIZ = pathlib.Path(__file__).resolve().parents[2]; K = '#14161a'
def ic(n, x=400, y=400, s=560, cor=K, rot=0, esp=0): b = I[n]['body'].replace('currentColor', cor); return f'<g transform="translate({x} {y}) rotate({rot}) scale({-s/512 if esp else s/512} {s/512}) translate(-256 -256)">{b}</g>'
def fora(n, x=400, y=400, s=560, rot=0, esp=0, g=26): return f'<g mask="none" style="mix-blend-mode:normal">{ic(n, x, y, s, "#f0f", rot, esp).replace("<path", f"<path stroke=#f0f stroke-width={g} stroke-linejoin=round".replace("=#f0f", chr(61)+chr(34)+"#f0f"+chr(34)).replace(f"={g}", f"={chr(34)}{g}{chr(34)}").replace("=round", "="+chr(34)+"round"+chr(34)))}</g>'
def pol(n, r, f, x=400, y=400, g0=0): return ''.join(f'<g transform="translate({x} {y}) rotate({g0 + 360 * i / n}) translate(0 {-r})">{f}</g>' for i in range(n))
L = lambda d, w=5, c=K: f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
C = lambda r, w=5, x=400, y=400, c=K, f='none': f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" stroke="{c}" stroke-width="{w}"/>'
PT = lambda r, c=K: f'<circle r="{r}" fill="{c}"/>'
def petala(a, b): return f'M0 {a} C{b} {a * .3} {b} {-a * .3} 0 {-a} C{-b} {-a * .3} {-b} {a * .3} 0 {a}Z'
def mandala(r, n=12, k=1): s = r / 330; return C(r * .2, 5) + pol(n, r * .33, L(petala(r * .13, r * .1), 5) + PT(r * .018)) + pol(n, r * .58, L(petala(r * .2, r * .16), 6) + L(petala(r * .12, r * .08), 3), g0=180 / n) + pol(n * 2, r * .84, PT(r * .016)) + pol(n, r * .88, L(petala(r * .11, r * .11), 5) + PT(r * .022)) + pol(n * 3, r * 1.03, PT(r * .009))
def raios(r0, r1, n, w=3): return pol(n, 0, f'<path d="M0 {-r0}V{-r1}" stroke="{K}" stroke-width="{w}"/>')
FOLHA = lambda x, y, s, rot, c=K: f'<g transform="translate({x} {y}) rotate({rot}) scale({s})"><path d="M0 0C-46 -50 -40 -130 0 -190C40 -130 46 -50 0 0Z" fill="{c}"/><path d="M0 -6V-176M0 -40L-24 -62M0 -40L24 -62M0 -78L-27 -102M0 -78L27 -102M0 -116L-20 -138M0 -116L20 -138" stroke="#f0f" stroke-width="7" fill="none"/></g>'
emb = base64.b64encode((RAIZ / 'club/assets/emblema.webp').read_bytes()).decode(); fonte = base64.b64encode((RAIZ / 'assets/bc-700i.ttf').read_bytes()).decode()
# faixas: repetem em volta do membro (a esquerda casa com a direita)
onda = lambda y, a, n=2: f'M0 {y}' + ''.join(f'C{800 / n * (i + .25)} {y - a} {800 / n * (i + .25)} {y - a} {800 / n * (i + .5)} {y}S{800 / n * (i + .75)} {y + a} {800 / n * (i + 1)} {y}' for i in range(n))
def calcadao(): return ''.join(f'<path d="{onda(250 + i * 100, 74)}V{300 + i * 100}' + 'H0Z" fill="none"/>' for i in range(0)) + ''.join(f'<path d="{onda(y, 80)}" fill="none" stroke="{K}" stroke-width="46"/>' for y in (290, 400, 510)) + ''.join(f'<path d="M0 {y}H800" stroke="{K}" stroke-width="14"/>' for y in (170, 630))
def tribal(): s = f'<path d="M0 0C60 -130 150 -120 200 -20C150 -60 96 -50 74 10C60 46 30 40 0 0Z" fill="{K}"/><path d="M200 20C140 130 50 120 0 20C50 62 104 50 126 -10C140 -46 170 -40 200 20Z" fill="{K}"/>'; return ''.join(f'<g transform="translate({200 * i} 400) scale(1 1.25)">{s}</g>' for i in range(4))
def geo(): return ''.join(f'<path d="M{100 * i} 400L{100 * i + 50} 300L{100 * i + 100} 400L{100 * i + 50} 500Z" fill="none" stroke="{K}" stroke-width="12"/><path d="M{100 * i + 50} 350L{100 * i + 75} 400L{100 * i + 50} 450L{100 * i + 25} 400Z" fill="{K}"/><path d="M{100 * i} 262L{100 * i + 50} 216L{100 * i + 100} 262ZM{100 * i} 538L{100 * i + 50} 584L{100 * i + 100} 538Z" fill="{K}"/>' for i in range(8)) + ''.join(f'<path d="M0 {y}H800" stroke="{K}" stroke-width="{w}"/>' for y, w in ((280, 8), (520, 8), (190, 18), (610, 18)))
def linhas(): return ''.join(f'<path d="M0 {y}H800" stroke="{K}" stroke-width="{w}"/>' for y, w in ((270, 70), (360, 14), (530, 70), (440, 14))) + ''.join(f'<circle cx="{40 * i + 20}" cy="400" r="8" fill="{K}"/>' for i in range(20))
rio = f'<clipPath id="r"><circle cx="400" cy="400" r="290"/></clipPath><g clip-path="url(#r)"><circle cx="520" cy="330" r="92" fill="#c8451b"/>' + ''.join(f'<path d="M100 {y}H700" stroke="#f0f" stroke-width="{w}"/>' for y, w in ((345, 7), (368, 10), (394, 13))) + f'<path d="M90 520C150 500 190 470 215 400C235 330 262 236 318 232C372 230 396 320 420 388C446 440 500 470 560 478C620 484 670 500 720 520Z" fill="{K}"/><path d="M322 240L640 424" stroke="{K}" stroke-width="4"/>' + ''.join(f'<path d="{onda(y, 20, 4)}" fill="none" stroke="{K}" stroke-width="{w}"/>' for y, w in ((548, 12), (584, 10), (618, 8), (650, 6))) + '</g>' + C(300, 9) + C(322, 3)
D = [ # (id, traço cheio, parte sombreada em pontos)
 ('nh', f'<image href="data:image/webp;base64,{emb}" x="90" y="90" width="620" height="620"/>', ''),
 ('tigre', ic('tiger-head', 400, 430, 500) + FOLHA(210, 600, .9, -62) + FOLHA(590, 600, .9, 62) + FOLHA(250, 680, .9, -95) + FOLHA(550, 680, .9, 95), C(250, 0, y=400, f='#000') ),
 ('leao', ic('lion', 400, 450, 500) + ic('crown', 380, 130, 210), ''),
 ('adaga', ic('dagger-rose', s=680), ''),
 ('dragao', ic('sea-dragon', s=700), ''),
 ('corvo', fora('raven', 420, 440, 480) + ic('raven', 420, 440, 480), C(290, 0, 380, 370, f='#000')),
 ('lotus', ic('lotus', 400, 470, 300) + pol(9, 250, L(petala(52, 30), 5) + PT(8), 400, 470, -90 - 0) .replace('<g', '<g', 1) + C(190, 4, 400, 470), ''),
 ('bussola', C(300, 5) + C(276, 12) + C(120, 4) + raios(230, 262, 72, 3) + pol(4, 0, f'<path d="M0 -350L30 -60L0 0Z" fill="{K}"/><path d="M0 -350L-30 -60L0 0Z" fill="none" stroke="{K}" stroke-width="5"/>') + pol(4, 0, f'<path d="M0 -230L24 -56L0 0Z" fill="{K}"/><path d="M0 -230L-24 -56L0 0Z" fill="none" stroke="{K}" stroke-width="4"/>', g0=45), C(210, 0, f='#000')),
 ('beijaflor', ic('hummingbird', 330, 380, 480, '#0f6b57') + ic('vine-flower', 590, 560, 300, '#a3205a') + FOLHA(480, 690, .8, -70, '#1f5a34') + FOLHA(700, 380, .8, 20, '#1f5a34'), ''),
 ('cobra', ic('snake-tongue', s=640), ''),
 ('caveira', ic('crowned-skull', 400, 360, 500) + ic('rose', 180, 620, 250, '#8d1822') + ic('rose', 620, 620, 250, '#8d1822', esp=1), ''),
 ('escorpiao', ic('scorpion', s=640), ''),
 ('aguia', ic('eagle-emblem', s=700), ''),
 ('oni', ic('oni', 400, 410, 600), C(250, 0, 400, 400, f='#000')),
 ('samurai', f'<circle cx="400" cy="340" r="250" fill="#a81f1c"/>' + fora('samurai-helmet', 400, 430, 520, g=20) + ic('samurai-helmet', 400, 430, 520), ''),
 ('tucano', ic('toucan', 420, 360, 470) + FOLHA(250, 700, 1.3, -50, '#1f5a34') + FOLHA(330, 720, 1.4, -15, '#246b3c') + FOLHA(430, 720, 1.3, 20, '#1f5a34') + FOLHA(520, 700, 1.1, 55, '#246b3c'), ''),
 ('ancora', ic('anchor', 400, 360, 520) + '<clipPath id="a"><ellipse cx="400" cy="640" rx="330" ry="110"/></clipPath><g clip-path="url(#a)">' + ''.join(f'<path d="{onda(y, 34, 4)}" fill="none" stroke="#1d4f78" stroke-width="{w}"/>' for y, w in ((610, 16), (655, 12), (695, 8))) + '</g>', ''),
 ('rio', rio, ''), ('mandala', mandala(330), C(250, 0, f='#000')),
 ('honor', f'<text x="400" y="440" text-anchor="middle" font-family="BC" font-size="250" textLength="720" lengthAdjust="spacingAndGlyphs" fill="{K}">HONOR</text>' + L('M40 500C220 470 580 540 760 480', 10) + L('M120 540C300 515 520 565 680 528', 5), ''),
 ('rosa', ic('shut-rose', 400, 400, 680), ''),
 ('calcadao', calcadao(), ''), ('tribal', tribal(), ''), ('geo', geo(), ''), ('linhas', linhas(), ''),
]
assert len(D) == 25
with tempfile.TemporaryDirectory() as t:
  for k, a, b in D:
    for n, x in (('a', a), ('b', b)): open(f'{t}/{k}.{n}.html', 'w').write(f'<style>@font-face{{font-family:BC;src:url(data:font/ttf;base64,{fonte})}}body{{margin:0}}</style><svg width="800" height="800" xmlns="http://www.w3.org/2000/svg">{x}</svg>')
  open(f'{t}/r.cjs', 'w').write("const{chromium}=require('playwright'),fs=require('fs');(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:800,height:800}});for(const f of fs.readdirSync(__dirname).filter(f=>f.endsWith('.html'))){await p.goto('file://'+__dirname+'/'+f);await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:__dirname+'/'+f.replace('.html','.png'),omitBackground:true})}await b.close()})()"); subprocess.run(['node', f'{t}/r.cjs'], check=True)
  T = np.zeros((2000, 2000, 4), 'f4'); rng = np.random.default_rng(7)
  for i, (k, a, b) in enumerate(D):
    A, B = (np.asarray(Image.open(f'{t}/{k}.{n}.png').convert('RGBA')).astype('f4') / 255 for n in 'ab'); rosa = (A[..., 0] > .55) & (A[..., 2] > .55) & (A[..., 1] < .45); corte = gf(rosa.astype('f4'), .8); alfa = A[..., 3] * (1 - np.clip(corte * 1.6, 0, 1)); cor = np.where(rosa[..., None], .08, A[..., :3])
    if k == 'nh': l = A[..., :3].mean(-1); alfa = A[..., 3] * np.clip(1.25 - l * 1.1, .25, 1); cor = np.full_like(cor, .08) # emblema em preto e cinza
    # sombreado: dentro das áreas cheias, clareia em pontos de baixo para cima; por fora, a mancha do segundo desenho vira pontilhado
    yy, xx = np.mgrid[0:800, 0:800] / 800; fundo = gf(B[..., 3], 30)
    pts = np.zeros((800, 800), 'f4'); m = 15000; px = rng.random((m, 2)) * 790 + 5; dens = fundo * np.clip(1.15 - np.hypot(xx - .5, yy - .5) * 1.7, 0, 1) * np.clip(yy * 1.25, .1, 1)
    for x, y in px:
      if rng.random() < dens[int(y), int(x)] * .75: yi, xi = int(y), int(x); pts[yi - 1:yi + 2, xi - 1:xi + 2] = 1
    livre = 1 - np.clip(gf((A[..., 3] > .1).astype('f4'), 5) * 3, 0, 1) if not rosa.any() else 1 - np.clip(gf((A[..., 3] > .1).astype('f4'), 4) * 3, 0, 1)
    pts = gf(pts, .7) * livre; grao = np.clip(.93 + .1 * gf(rng.standard_normal((800, 800)), 3) * 6, .78, 1)
    if k not in ('calcadao', 'tribal', 'geo', 'linhas', 'honor', 'nh') and not b: clar = np.clip((gf(alfa, 14) - .55) * 1.5, 0, .5) * np.clip(1.1 - yy, .2, 1); rui = rng.random((400, 400)).repeat(2, 0).repeat(2, 1); alfa = alfa * np.where(rui < clar, .35, 1)
    al = np.maximum(alfa * grao, pts * .9); cor = np.where((alfa > pts)[..., None], cor, .08); peso = np.concatenate([cor * al[..., None], al[..., None]], -1).reshape(400, 2, 400, 2, 4).mean((1, 3)); T[i // 5 * 400:i // 5 * 400 + 400, i % 5 * 400:i % 5 * 400 + 400] = peso
  al = T[..., 3:]; rgb = np.where(al > .004, T[..., :3] / np.maximum(al, .004), .08); Image.fromarray((np.clip(np.concatenate([rgb, al], -1), 0, 1) * 255).round().astype('u1')).save(OUT, quality=72, alpha_quality=85, method=6, exact=True); print(os.path.getsize(OUT) >> 10, 'KB', ' '.join(k for k, _, _ in D))
