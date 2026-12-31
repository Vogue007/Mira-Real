"""Artes da Temporada (Ranking, Missões, Passe). Uso: python3 tools/temporada/artes.py <pasta assets do pacote NHSeason>
Lê o pacote e as artes que o jogo já tem e grava em assets/temporada/."""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps
SRC, ROOT = Path(sys.argv[1]), Path(__file__).resolve().parents[2]
OUT, G = ROOT / 'assets/temporada', ROOT / 'assets'
OUT.mkdir(exist_ok=True)
rgb = lambda p: Image.open(p).convert('RGB')
def save(im, name, q=80): im.save(OUT / name, 'WEBP', quality=q, method=6); print(name, im.size, (OUT / name).stat().st_size)

# metal sobre preto -> transparência: mesmo efeito da composição "screen", sem o custo dela no celular
for k, s in (('cup', 320), ('ticket', 360), ('nx', 144), ('stack', 144)):
    im = rgb(SRC / f'{k}.webp')
    if s < 200: im = im.point(lambda v: min(255, int(v * 1.35)))  # moeda pequena: mais luz para não apagar
    r, g, b = im.split(); a = ImageChops.lighter(ImageChops.lighter(r, g), b)
    a = a.point(lambda v: 0 if v < 7 else min(255, int(v * 1.25)))
    px = [(0, 0, 0) if not A else tuple(min(255, c * 255 // A) for c in p) for p, A in zip(im.getdata(), a.getdata())]
    im.putdata(px); im.putalpha(a); save(im.resize((s, s), Image.LANCZOS), f'{k}.webp', 84)

# missões do pacote
for k in ('m0', 'm1', 'm2'): save(rgb(SRC / f'{k}.webp').resize((880, 287), Image.LANCZOS), f'{k}.webp', 78)

# retratos: os dois do pacote e os outros três operadores, da mesma arte do menu
for k in ('atlas', 'raven'): save(rgb(SRC / f'{k}.webp').resize((560, 566), Image.LANCZOS), f'{k}.webp', 80)
H = rgb(G / 'herois.webp')
for k, box in (('luna', (1354, 70, 1774, 490)), ('maya', (1040, 78, 1420, 458)), ('kaio', (330, 50, 750, 470))):
    save(H.crop(box).resize((560, 560), Image.LANCZOS), f'{k}.webp', 80)

# jogador sem retrato: silhueta neutra, um metal por posição
city = rgb(G / 'sala.webp').crop((800, 60, 1300, 560)).resize((560, 560), Image.LANCZOS)
sil = Image.open(G / 'cards/shadow_s.webp').convert('RGBA').split()[3]
w, h = sil.size; x0, y0, x1, _ = sil.getbbox(); cx = int(w * .515); half = int(w * .235)
sil = sil.crop((cx - half, y0 - 18, cx + half, y0 - 18 + 2 * half)).resize((560, 560), Image.BICUBIC).filter(ImageFilter.GaussianBlur(3)).point(lambda v: max(0, min(255, (v - 100) * 5)))
for name, dark, mid, light in (('n1', '#120b04', '#8a5a1c', '#ffd070'), ('n2', '#060b14', '#4b6484', '#dceaff'), ('n3', '#120804', '#7c4526', '#f0a678')):
    im = ImageOps.colorize(ImageOps.autocontrast(ImageOps.grayscale(city)), dark, light, mid)
    im = Image.blend(im, Image.new('RGB', im.size, dark), .42)
    halo = Image.new('L', im.size); ImageDraw.Draw(halo).ellipse((90, 40, 470, 480), fill=150)
    im.paste(Image.new('RGB', im.size, mid), mask=halo.filter(ImageFilter.GaussianBlur(70)))
    rim = ImageChops.subtract(sil, sil.filter(ImageFilter.GaussianBlur(9)).point(lambda v: max(0, int((v - 60) * 1.35))))
    glow = sil.filter(ImageFilter.GaussianBlur(14)); im.paste(Image.new('RGB', im.size, light), mask=glow.point(lambda v: int(v * .4)))
    im.paste(Image.new('RGB', im.size, dark), mask=sil)
    im.paste(Image.new('RGB', im.size, light), mask=ImageChops.multiply(rim, sil))
    save(im, f'{name}.webp', 76)

# objetivos que o pacote não ilustra: abates e tiros de rifle (figura à direita, mira à esquerda, como nas outras)
S = 3
def mira(im, cx, cy, r, cor, luneta):
    lay = Image.new('L', (im.width * S, im.height * S)); d = ImageDraw.Draw(lay); c = lambda R: tuple(int(v * S) for v in (cx - R, cy - R, cx + R, cy + R))
    d.ellipse(c(r), outline=255, width=4 * S)
    if luneta: d.ellipse(c(r - 9), outline=130, width=2 * S)
    else: d.arc(c(r * .62), 20, 160, 210, 3 * S); d.arc(c(r * .62), 200, 340, 210, 3 * S)
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        a, b = (.12, .96) if luneta else (.45, 1.22)
        d.line([int(v * S) for v in (cx + dx * r * a, cy + dy * r * a, cx + dx * r * b, cy + dy * r * b)], 255, 3 * S)
        if luneta:
            for t in (.3, .48, .66): d.line([int(v * S) for v in (cx + dx * r * t - dy * 8, cy + dy * r * t - dx * 8, cx + dx * r * t + dy * 8, cy + dy * r * t + dx * 8)], 230, 2 * S)
    d.ellipse(c(4), fill=255); lay = lay.resize(im.size, Image.LANCZOS)
    im.paste(Image.new('RGB', im.size, cor), mask=lay.filter(ImageFilter.GaussianBlur(9)).point(lambda v: min(255, v * 2)))
    im.paste(Image.new('RGB', im.size, '#ffffff'), mask=lay)
sala = rgb(G / 'sala.webp')
a = sala.crop((921, 10, 2021, 369)); mira(a, 330, 185, 128, '#ffb23c', True); save(a.resize((880, 287), Image.LANCZOS), 'm3.webp', 78)
b = sala.crop((640, 60, 1740, 419)).copy(); b = Image.blend(b, Image.new('RGB', b.size, '#0a1a30'), .2)
rv = rgb(SRC / 'raven.webp').crop((0, 0, 780, 560)).resize((590, 424), Image.LANCZOS).crop((0, 10, 590, 369))
m = Image.new('L', rv.size, 255); d = ImageDraw.Draw(m)
for i in range(150): d.line((i, 0, i, 359), fill=int(255 * i / 150))
b.paste(rv, (510, 0), m); mira(b, 290, 180, 108, '#ff4a3c', False); save(b.resize((880, 287), Image.LANCZOS), 'm4.webp', 78)
# fundo das três telas: versão leve e já escurecida da arte da arena
bg = Image.blend(sala, Image.new('RGB', sala.size, '#080c14'), .8).resize((1200, 462), Image.LANCZOS); save(bg, 'fundo.webp', 60)
