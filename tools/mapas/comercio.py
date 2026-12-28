#!/usr/bin/env python3
"""Letreiros, geladeira, produtos e cartazes dos comércios do Morro do Sol. Uso: python3 tools/mapas/comercio.py <pasta das fontes .ttf>
Fontes (pacotes @fontsource): Lilita One, Pacifico, Bebas Neue e Lobster (OFL 1.1) e Permanent Marker (Apache 2.0)."""
import os, sys, random, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'honor'); R = random.Random(11); W = Image.new('RGBA', (2048, 2048), (60, 50, 40, 0))
def f(n, s): return ImageFont.truetype(os.path.join(sys.argv[1], n + '.ttf'), s)
def wear(im, k=.22, seed=3):
    g = np.random.RandomState(seed); h, w = im.height, im.width; n = np.asarray(Image.fromarray((g.rand(9, 30) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255; v = np.asarray(Image.fromarray((g.rand(2, 90) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
    a = np.asarray(im, np.float32).copy(); edge = np.minimum(np.minimum(np.arange(w)[None, :], w - 1 - np.arange(w)[None, :]), np.minimum(np.arange(h)[:, None], h - 1 - np.arange(h)[:, None])); a[..., :3] *= (1 - k * (n * .5 + v * .5) - .25 * np.clip(1 - edge / 14, 0, 1))[..., None]; return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def text(d, xy, t, font, size, fill, width, stroke=None, sw=0):
    while d.textlength(t, f(font, size)) > width: size -= 2
    d.text(xy, t, font=f(font, size), fill=fill, anchor='mm', stroke_width=sw, stroke_fill=stroke)
def sign(i, name, sub, bg, fg, font, accent, art=None):
    im = Image.new('RGBA', (1024, 256), bg + (255,)); d = ImageDraw.Draw(im); d.rectangle((0, 204, 1024, 256), fill=accent); d.rectangle((0, 198, 1024, 206), fill=(250, 246, 236)); x = 512
    if art: art(d); x = 610
    text(d, (x + 4, 105), name, font, 150, tuple(int(c * .35) for c in bg), 780 if art else 960); text(d, (x, 100), name, font, 150, fg, 780 if art else 960); text(d, (512, 231), sub, 'bebas-neue', 44, (255, 255, 255), 960)
    W.paste(wear(im, seed=i), (i % 2 * 1024, i // 2 * 256))
def sun(d): d.ellipse((60, 40, 180, 160), fill=(255, 206, 60)); [d.line((120 + 68 * math.cos(a), 100 + 68 * math.sin(a), 120 + 92 * math.cos(a), 100 + 92 * math.sin(a)), fill=(255, 206, 60), width=12) for a in np.arange(0, 6.2, .5236)]
def bread(d): [d.ellipse((40 + k * 34, 70 + k * 14, 150 + k * 34, 130 + k * 14), fill=(214, 146, 64), outline=(140, 82, 30), width=5) or d.line((74 + k * 34, 86 + k * 14, 96 + k * 34, 114 + k * 14), fill=(250, 214, 150), width=6) for k in range(3)]
def fruit(d): [d.ellipse((x, y, x + 74, y + 74), fill=c, outline=(40, 40, 20), width=4) for x, y, c in ((40, 90, (240, 140, 30)), (104, 96, (200, 40, 34)), (74, 44, (120, 180, 50)), (150, 60, (250, 210, 60)))]
def burger(d): d.pieslice((50, 40, 210, 170), 180, 360, fill=(222, 150, 66)); d.rectangle((44, 106, 216, 122), fill=(90, 170, 60)); d.rectangle((50, 122, 210, 142), fill=(110, 58, 30)); d.rounded_rectangle((50, 142, 210, 176), 14, fill=(222, 150, 66))
def ox(d): d.rounded_rectangle((60, 70, 200, 150), 34, fill=(250, 240, 230)); d.ellipse((40, 40, 110, 110), fill=(250, 240, 230)); d.line((50, 50, 30, 24), fill=(250, 240, 230), width=12); d.line((96, 46, 114, 22), fill=(250, 240, 230), width=12); [d.rectangle((x, 140, x + 16, 186), fill=(250, 240, 230)) for x in (76, 104, 158, 180)]
sign(0, 'Bar do Sol', 'CERVEJA GELADA  •  PETISCOS  •  SINUCA', (176, 28, 24), (255, 232, 170), 'pacifico', (110, 14, 14), sun)
sign(1, 'Mercearia do Zé', 'FRIOS  •  LIMPEZA  •  CARVÃO  •  GÁS', (18, 92, 52), (255, 226, 90), 'lobster', (196, 40, 30))
sign(2, 'PÃO QUENTE', 'PADARIA E CONFEITARIA  •  PÃO A TODA HORA', (244, 196, 60), (120, 40, 20), 'lilita-one', (120, 40, 20), bread)
sign(3, 'BOI GORDO', 'AÇOUGUE  •  CARNES E LINGUIÇA CASEIRA', (190, 30, 34), (255, 255, 255), 'lilita-one', (40, 30, 30), ox)
sign(4, 'HORTIFRUTI', 'FRUTAS E VERDURAS DIRETO DA ROÇA', (238, 238, 222), (34, 120, 50), 'lilita-one', (230, 120, 30), fruit)
sign(5, 'Lanches da Lua', 'X-TUDO  •  PASTEL  •  AÇAÍ  •  SUCO', (26, 40, 100), (255, 214, 70), 'lobster', (220, 60, 40), burger)
sign(6, 'BEBIDAS', 'DEPÓSITO  •  GELO  •  CARVÃO  •  ENTREGAMOS', (14, 96, 160), (255, 255, 255), 'bebas-neue', (240, 180, 30))
sign(7, 'MERCADO DO MORRO', 'FEIRA TODO DIA  •  ENTRADA LIVRE', (228, 120, 30), (255, 250, 235), 'lilita-one', (30, 80, 60))
# Geladeira de porta de vidro (512 x 1024)
def bottle(d, x, y, w, h, c, cap=(200, 170, 60), label=None): # y: base
    d.rounded_rectangle((x, y - h * .66, x + w, y), w * .16, fill=c); d.polygon([(x, y - h * .62), (x + w, y - h * .62), (x + w * .66, y - h * .82), (x + w * .34, y - h * .82)], fill=c); d.rectangle((x + w * .34, y - h * .97, x + w * .66, y - h * .8), fill=c); d.rectangle((x + w * .3, y - h, x + w * .7, y - h * .94), fill=cap)
    d.rectangle((x + w * .06, y - h * .48, x + w * .94, y - h * .16), fill=label or (238, 232, 214)); d.rectangle((x + w * .06, y - h * .36, x + w * .94, y - h * .28), fill=R.choice([(190, 40, 30), (30, 90, 160), (30, 120, 60), (220, 150, 30)])); d.rectangle((x + w * .12, y - h * .6, x + w * .22, y - h * .04), fill=tuple(min(255, int(v * 1.6 + 30)) for v in c))
def can(d, x, y, w, h, c): d.rounded_rectangle((x, y - h, x + w, y), w * .14, fill=c); d.rectangle((x + w * .05, y - h, x + w * .95, y - h * .93), fill=(200, 200, 200)); d.ellipse((x + w * .2, y - h * .7, x + w * .8, y - h * .3), fill=tuple(min(255, v + 90) for v in c)); d.rectangle((x + w * .1, y - h * .9, x + w * .2, y - h * .06), fill=tuple(min(255, v + 60) for v in c))
im = Image.new('RGBA', (512, 1024), (190, 24, 24, 255)); d = ImageDraw.Draw(im); d.rectangle((14, 12, 498, 150), fill=(214, 34, 30)); text(d, (256, 82), 'Geladinha!', 'pacifico', 100, (255, 255, 255), 440); d.rectangle((26, 166, 486, 940), fill=(196, 214, 220)); d.rectangle((44, 184, 468, 922), fill=(34, 52, 60))
for k in range(4):
    y = 358 + k * 184; g = Image.new('RGBA', (424, 184)); ImageDraw.Draw(g).rectangle((0, 0, 424, 60), fill=(210, 236, 255, 70)); im.alpha_composite(g.filter(ImageFilter.GaussianBlur(22)), (44, y - 174))
    for i in range(8): (bottle(d, 54 + i * 51, y, 42, 150, R.choice([(92, 54, 20), (30, 84, 40), (70, 34, 16)])) if k < 2 else can(d, 54 + i * 51, y, 43, 82, R.choice([(180, 28, 28), (30, 60, 140), (220, 150, 30), (40, 130, 70)])) or can(d, 54 + i * 51, y - 84, 43, 60, (170, 170, 176)))
    d.rectangle((44, y, 468, y + 9), fill=(214, 220, 222))
g = Image.new('RGBA', (512, 1024)); q = ImageDraw.Draw(g); q.polygon([(90, 922), (250, 184), (330, 184), (170, 922)], fill=(220, 240, 250, 46)); im.alpha_composite(g); d = ImageDraw.Draw(im); d.rectangle((450, 430, 470, 640), fill=(230, 230, 230)); d.rectangle((26, 960, 486, 1010), fill=(40, 40, 42)); [d.line((40, y, 472, y), fill=(90, 90, 92), width=4) for y in range(968, 1008, 9)]; W.paste(wear(im, .15, 40), (0, 1024))
# Fileiras de produtos recortadas (1024 x 256): garrafas, latas e pacotes, pães e carnes
def strip(y, draw): im = Image.new('RGBA', (1024, 256), (60, 50, 40, 0)); draw(ImageDraw.Draw(im)); W.paste(im, (512, 1024 + y))
def bottles(d):
    x = 6
    while x < 980: w = R.randint(36, 50); bottle(d, x, 255, w, R.randint(170, 246), R.choice([(96, 54, 20), (34, 92, 44), (190, 150, 70), (150, 190, 200), (120, 24, 24), (60, 34, 18)]), label=R.choice([(240, 234, 214), (230, 200, 90), (200, 60, 50), (240, 240, 240)])); x += w + R.randint(3, 9)
def packs(d):
    x = 4
    while x < 960:
        c = R.choice([(214, 60, 40), (244, 186, 50), (40, 110, 180), (60, 150, 80), (240, 236, 224), (150, 70, 160), (230, 120, 40)])
        if R.random() < .35: w = R.randint(44, 54); h = R.randint(70, 100); can(d, x, 255, w, h, c); can(d, x, 253 - h, w, h, c)
        else:
            w = R.randint(60, 104); h = R.randint(120, 236); d.rounded_rectangle((x, 255 - h, x + w, 255), 8, fill=c, outline=tuple(int(v * .6) for v in c), width=4); d.ellipse((x + w * .15, 255 - h * .82, x + w * .85, 255 - h * .48), fill=tuple(min(255, int(v * .5 + 130)) for v in c)); d.rectangle((x + w * .14, 255 - h * .4, x + w * .86, 255 - h * .3), fill=(250, 250, 244)); d.rectangle((x + w * .24, 255 - h * .24, x + w * .76, 255 - h * .18), fill=tuple(int(v * .5) for v in c))
        x += w + R.randint(2, 7)
def breads(d):
    d.rectangle((0, 238, 1024, 256), fill=(120, 82, 46)); 
    for r in range(3):
        for i in range(13): x = i * 78 + (r % 2) * 34; y = 236 - r * 46; c = R.choice([(206, 138, 62), (224, 162, 84), (180, 110, 46)]); d.ellipse((x, y - 58, x + 98, y), fill=c, outline=(130, 78, 30), width=4); d.line((x + 26, y - 40, x + 44, y - 16), fill=(248, 212, 150), width=6); d.line((x + 52, y - 42, x + 70, y - 18), fill=(248, 212, 150), width=6)
def meats(d):
    d.rectangle((0, 0, 1024, 12), fill=(170, 172, 172))
    for i in range(12):
        x = 20 + i * 84; d.line((x + 32, 8, x + 32, 40), fill=(190, 190, 190), width=5)
        if i % 3 == 2: [d.ellipse((x + 12 + (k % 2) * 10, 34 + k * 40, x + 46 + (k % 2) * 10, 82 + k * 40), fill=(150, 50, 36), outline=(96, 26, 20), width=3) for k in range(5)]
        else: h = R.randint(150, 226); d.rounded_rectangle((x, 34, x + 66, 34 + h), 28, fill=(168, 40, 38), outline=(110, 22, 22), width=4); d.rounded_rectangle((x + 6, 44, x + 22, 24 + h), 8, fill=(236, 208, 190)); d.ellipse((x + 30, 70, x + 56, 110), fill=(232, 200, 182))
[strip(k * 256, s) for k, s in enumerate((bottles, packs, breads, meats))]
# Cartazes (512 x 256) e lousa
def poster(k, draw): im = Image.new('RGBA', (512, 256), (255, 255, 255, 255)); draw(im, ImageDraw.Draw(im)); W.paste(wear(im, .2, 60 + k), (1536, 1024 + k * 256))
def offer(im, d): d.rectangle((0, 0, 512, 256), fill=(252, 220, 40)); d.rectangle((0, 0, 512, 66), fill=(206, 30, 26)); text(d, (256, 36), 'OFERTA DO DIA', 'bebas-neue', 64, (255, 255, 255), 480); text(d, (150, 150), 'Arroz 5 kg', 'permanent-marker', 60, (20, 20, 20), 270); text(d, (396, 158), '24,90', 'permanent-marker', 90, (206, 30, 26), 210)
def chalk(im, d): d.rectangle((0, 0, 512, 256), fill=(120, 82, 46)); d.rectangle((14, 14, 498, 242), fill=(34, 44, 38)); text(d, (256, 48), 'Hoje tem', 'pacifico', 48, (250, 240, 200), 400); [(d.text((40, 82 + i * 38), a, font=f('permanent-marker', 30), fill=(236, 236, 228)), d.text((472, 82 + i * 38), p, font=f('permanent-marker', 30), fill=(250, 210, 90), anchor='ra')) for i, (a, p) in enumerate((('Feijoada', '22'), ('Pastel', '8'), ('Caldo de cana', '6'), ('Coxinha', '7')))]
def gas(im, d): d.rectangle((0, 0, 512, 256), fill=(20, 80, 150)); text(d, (300, 90), 'TEMOS GÁS', 'lilita-one', 90, (255, 255, 255), 380); text(d, (300, 184), 'E ÁGUA MINERAL', 'bebas-neue', 60, (255, 220, 60), 380); d.rounded_rectangle((26, 84, 106, 224), 24, fill=(210, 210, 210)); d.rectangle((44, 58, 88, 86), fill=(170, 170, 170))
def fiado(im, d): d.rectangle((0, 0, 512, 256), fill=(240, 236, 222)); text(d, (256, 90), 'FIADO SÓ AMANHÃ', 'permanent-marker', 80, (170, 24, 20), 470); text(d, (256, 180), 'Aceitamos pix', 'pacifico', 60, (24, 100, 90), 440)
[poster(k, p) for k, p in enumerate((offer, chalk, gas, fiado))]
for q, n in (('h', 2048), ('m', 1024), ('l', 1024)): W.resize((n, n), Image.LANCZOS).save(f'{OUT}/{q}/comercio.webp', quality=80 if q == 'h' else 76, method=5)
W.convert('RGB').resize((1200, 1200)).save('/tmp/com.jpg')
