#!/usr/bin/env python3
"""Janelas, portas, letreiros e placas dos dois mapas: 4 x 4 quadros por imagem. Uso: python3 tools/mapas/fachadas.py [fonte.ttf]"""
import os, sys, random, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'honor'); S = 512; R = random.Random(7)
FONT = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def f(n): return ImageFont.truetype(FONT, n)
def new(c=None): return Image.new('RGBA', (S, S), c or (0, 0, 0, 0))
def rect(d, a, c, o=None, w=1): d.rectangle(a, fill=c, outline=o, width=w)
def shade(im, k=.35, blur=16): # sombra por dentro da borda, para dar fundo
    a = im.getchannel('A'); e = a.filter(ImageFilter.GaussianBlur(blur)); return im
def dirt(im, amount=.3, rust=False):
    g = np.random.RandomState(R.randrange(9999)); n = Image.fromarray((g.rand(24, 24) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC); v = Image.fromarray((g.rand(3, 60) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC); fine = Image.fromarray((g.rand(S, S) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1))
    k = (np.asarray(n, np.float32) / 255 * .5 + np.asarray(v, np.float32) / 255 * .5); a = np.asarray(im, np.float32).copy(); a[..., :3] *= (1 - amount * k + (np.asarray(fine, np.float32) / 255 - .5) * .12)[..., None]
    if rust: m = np.clip((k - .66) * 4, 0, .55)[..., None]; a[..., :3] = a[..., :3] * (1 - m) + np.array([110, 58, 30]) * m
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def glass(d, a, dark=(26, 34, 40), sky=(96, 122, 138)):
    x0, y0, x1, y1 = a; 
    for y in range(int(y0), int(y1)): k = (y - y0) / (y1 - y0); d.line((x0, y, x1, y), fill=tuple(int(sky[i] * (1 - k) ** 2 + dark[i] * (1 - (1 - k) ** 2)) for i in range(3)) + (255,))
    d.polygon([(x0 + (x1 - x0) * .15, y1), (x0 + (x1 - x0) * .55, y0), (x0 + (x1 - x0) * .72, y0), (x0 + (x1 - x0) * .32, y1)], fill=(120, 146, 160, 255))
def alu(frame=(205, 206, 204), curtain=None): # janela de correr com grade
    im = new((*[int(v * .72) for v in frame], 255)); d = ImageDraw.Draw(im); rect(d, (22, 22, 490, 470), (18, 20, 22)); glass(d, (34, 34, 478, 456))
    if curtain: 
        for i in range(12): x = 34 + i * 18; rect(d, (x, 34, x + 17, 440), tuple(int(c * (.7 + .3 * (i % 2))) for c in curtain))
    for x in (30, 250, 262, 474): rect(d, (x - 7, 26, x + 7, 464), frame)
    for y in (30, 460): rect(d, (24, y - 8, 488, y + 8), frame)
    rect(d, (0, 474, 512, 512), (150, 146, 138)); d.line((0, 474, 512, 474), fill=(90, 86, 80, 255), width=5); return dirt(im)
def grille(im, c=(226, 224, 216), style=0):
    d = ImageDraw.Draw(im)
    for x in range(48, 480, 48): d.line((x + 4, 14, x + 4, 474), fill=(20, 20, 20, 255), width=9); d.line((x, 14, x, 474), fill=c, width=10)
    for y in (60, 240, 420): d.line((14, y + 4, 498, y + 4), fill=(20, 20, 20, 255), width=8); d.line((14, y, 498, y), fill=c, width=10)
    if style:
        for x in range(72, 460, 96): d.ellipse((x - 20, 130, x + 20, 170), outline=c, width=8); d.ellipse((x - 20, 310, x + 20, 350), outline=c, width=8)
    return im
def shutters(c): # veneziana de madeira
    im = new((*[int(v * .55) for v in c], 255)); d = ImageDraw.Draw(im)
    for k in (0, 1):
        x = 20 + k * 238; rect(d, (x, 20, x + 232, 474), c); rect(d, (x + 24, 48, x + 208, 446), tuple(int(v * .35) for v in c))
        for y in range(52, 440, 22): rect(d, (x + 24, y, x + 208, y + 14), tuple(int(v * 1.05) if v < 240 else v for v in c)); d.line((x + 24, y + 15, x + 208, y + 15), fill=(20, 14, 10, 255), width=4)
    rect(d, (0, 480, 512, 512), (156, 150, 140)); return dirt(im, .4)
def door(c, kind=0): # portas: o quadro inteiro
    im = new((*[int(v * .5) for v in c], 255)); d = ImageDraw.Draw(im); rect(d, (26, 16, 486, 512), c)
    if kind == 0:
        for a in ((70, 60, 236, 230), (276, 60, 442, 230), (70, 270, 236, 470), (276, 270, 442, 470)): rect(d, a, tuple(int(v * .72) for v in c)); rect(d, (a[0] + 16, a[1] + 16, a[2] - 16, a[3] - 16), tuple(min(255, int(v * 1.1)) for v in c))
    elif kind == 1:
        for x in range(44, 480, 30): d.line((x, 16, x, 512), fill=tuple(int(v * .6) for v in c) + (255,), width=5); d.line((x + 6, 16, x + 6, 512), fill=tuple(min(255, int(v * 1.2)) for v in c) + (255,), width=4)
        rect(d, (150, 70, 360, 180), (30, 36, 40)); [d.line((x, 70, x, 180), fill=(190, 190, 186, 255), width=7) for x in range(170, 360, 36)]
    else: rect(d, (90, 60, 422, 210), (38, 46, 52)); d.line((90, 210, 422, 60), fill=(80, 96, 104, 255), width=8); rect(d, (60, 400, 452, 480), (128, 130, 130))
    d.ellipse((430, 280, 460, 310), fill=(206, 186, 120, 255)); return dirt(im, .45, kind > 0)
def roll(c, open_=0): # porta de enrolar
    im = new((*[int(v * .5) for v in c], 255)); d = ImageDraw.Draw(im)
    for y in range(34, 512, 26): rect(d, (22, y, 490, y + 13), tuple(min(255, int(v * 1.1)) for v in c)); rect(d, (22, y + 13, 490, y + 22), tuple(int(v * .72) for v in c)); d.line((22, y + 24, 490, y + 24), fill=(24, 24, 24, 255), width=4)
    rect(d, (0, 0, 512, 32), tuple(int(v * .66) for v in c)); rect(d, (0, 0, 20, 512), (84, 84, 82)); rect(d, (492, 0, 512, 512), (84, 84, 82)); return dirt(im, .4, True)
def sign(text, sub, bg, fg, size=96, alpha=True): # letreiro 512 x 256 no alto do quadro
    im = new(); d = ImageDraw.Draw(im); rect(d, (6, 130, 506, 382), bg, tuple(int(v * .5) for v in bg), 8); n = size
    while d.textlength(text, f(n)) > 450: n -= 2
    d.text((256, 232 if sub else 256), text, font=f(n), fill=fg, anchor='mm'); 
    if sub: 
        n = 40
        while d.textlength(sub, f(n)) > 450: n -= 2
        d.text((256, 330), sub, font=f(n), fill=fg, anchor='mm')
    return dirt(im, .3)
def bar():
    im = new((24, 18, 14, 255)); d = ImageDraw.Draw(im); g = Image.new('RGBA', (S, S)); q = ImageDraw.Draw(g); q.ellipse((90, -60, 420, 260), fill=(255, 214, 130, 150)); im.alpha_composite(g.filter(ImageFilter.GaussianBlur(60))); d = ImageDraw.Draw(im)
    for y in (130, 220): rect(d, (20, y, 492, y + 10), (92, 62, 36)); [rect(d, (30 + i * 23, y - R.randint(44, 62), 44 + i * 23, y), R.choice([(66, 92, 40), (132, 84, 32), (60, 40, 22), (176, 150, 90), (120, 30, 24)])) for i in range(20)]
    rect(d, (380, 250, 488, 512), (196, 40, 34)); rect(d, (392, 264, 476, 440), (150, 190, 204)); [rect(d, (398 + i * 20, 280 + j * 54, 412 + i * 20, 326 + j * 54), R.choice([(196, 150, 40), (40, 110, 60), (200, 200, 200)])) for i in range(4) for j in range(3)]
    rect(d, (0, 350, 366, 512), (198, 190, 174)); [d.line((x, 350, x, 512), fill=(160, 152, 136, 255), width=3) for x in range(0, 366, 40)]; [d.line((0, y, 366, y), fill=(160, 152, 136, 255), width=3) for y in range(390, 512, 40)]; rect(d, (0, 334, 372, 356), (110, 74, 44)); return dirt(im, .25)
def mural(k): # pintura de muro, com fundo transparente
    im = new(); d = ImageDraw.Draw(im); P = [[(255, 196, 40), (240, 90, 40), (30, 120, 190), (20, 40, 70)], [(60, 190, 150), (250, 210, 70), (220, 60, 110), (36, 24, 60)]][k]
    if k == 0:
        d.ellipse((130, 60, 390, 320), fill=P[0]); [d.polygon([(260 + 150 * np.cos(a), 190 + 150 * np.sin(a)), (260 + 215 * np.cos(a + .1), 190 + 215 * np.sin(a + .1)), (260 + 150 * np.cos(a + .2), 190 + 150 * np.sin(a + .2))], fill=P[1]) for a in np.arange(0, 6.28, .3926)]
        d.polygon([(0, 420), (120, 250), (220, 380), (330, 220), (512, 420), (512, 500), (0, 500)], fill=P[2]); [rect(d, (x, 400 - (x * 37) % 70, x + 44, 500), [(236, 120, 70), (250, 214, 120), (90, 190, 180), (230, 90, 110)][x // 50 % 4]) for x in range(6, 500, 50)]
    else:
        for i in range(9): x, y, r = R.randint(60, 450), R.randint(120, 400), R.randint(40, 100); d.ellipse((x - r, y - r, x + r, y + r), fill=P[i % 3])
        d.text((256, 262), 'MORRO', font=f(120), fill=(255, 255, 255), anchor='mm', stroke_width=12, stroke_fill=P[3]); d.text((256, 372), 'DO SOL', font=f(92), fill=P[1], anchor='mm', stroke_width=10, stroke_fill=P[3])
    return dirt(im, .4)
def ac():
    im = new(); d = ImageDraw.Draw(im); rect(d, (30, 120, 482, 420), (214, 212, 204), (120, 118, 112), 8); d.ellipse((60, 140, 320, 400), fill=(40, 42, 44, 255)); [d.ellipse((60 + i, 140 + i, 320 - i, 400 - i), outline=(150, 150, 146, 255), width=4) for i in range(8, 120, 22)]; [rect(d, (346, y, 464, y + 10), (150, 148, 142)) for y in range(150, 400, 24)]; return dirt(im, .35, True)
def factory(): # janelão de fábrica, com vidros quebrados
    im = new((58, 62, 62, 255)); d = ImageDraw.Draw(im)
    for i in range(6):
        for j in range(5): a = (12 + i * 83, 12 + j * 100, 84 + i * 83, 102 + j * 100); c = R.choice([(112, 136, 140), (134, 150, 146), (88, 112, 120), (30, 34, 36), (156, 164, 150)]); rect(d, a, c); d.line((a[0], a[3], a[2], a[1]), fill=tuple(min(255, v + 22) for v in c) + (255,), width=6)
    return dirt(im, .4, True)
def hazard():
    im = new((222, 176, 34, 255)); d = ImageDraw.Draw(im); [d.polygon([(x, 512), (x + 74, 512), (x + 74 + 512, 0), (x + 512, 0)], fill=(28, 27, 25, 255)) for x in range(-592, 512, 148)]; return dirt(im, .5, True)
def warn(text, mark):
    im = new(); d = ImageDraw.Draw(im); rect(d, (76, 40, 436, 472), (232, 184, 36), (30, 28, 24), 12); d.polygon([(256, 80), (396, 310), (116, 310)], fill=(30, 28, 24, 255)); d.text((256, 244), mark, font=f(120), fill=(232, 184, 36), anchor='mm'); n = 62
    while d.textlength(text, f(n)) > 320: n -= 2
    d.text((256, 398), text, font=f(n), fill=(30, 28, 24), anchor='mm'); return dirt(im, .35, True)
def panel():
    im = new((92, 104, 104, 255)); d = ImageDraw.Draw(im); rect(d, (30, 30, 482, 482), (122, 134, 132), (60, 68, 68), 8); [d.ellipse((60 + i * 104, 60, 140 + i * 104, 140), fill=(230, 228, 214, 255), outline=(30, 30, 30, 255), width=8) for i in range(4)]; [d.line((100 + i * 104, 100, 100 + i * 104 + R.randint(-24, 24), 72), fill=(180, 30, 24, 255), width=6) for i in range(4)]
    for i in range(6): 
        for j in range(3): d.ellipse((66 + i * 68, 190 + j * 60, 100 + i * 68, 224 + j * 60), fill=R.choice([(180, 40, 34), (60, 150, 80), (220, 170, 50), (50, 54, 54)]) + (255,))
    rect(d, (60, 380, 452, 452), (36, 42, 42)); return dirt(im, .4, True)
def vent():
    im = new((96, 100, 98, 255)); d = ImageDraw.Draw(im); [rect(d, (24, y, 488, y + 22), (150, 154, 150)) or d.line((24, y + 28, 488, y + 28), fill=(26, 28, 28, 255), width=12) for y in range(24, 480, 38)]; return dirt(im, .4, True)
def number(n, c):
    im = new(); d = ImageDraw.Draw(im); d.text((256, 256), n, font=f(300), fill=(*c, 235), anchor='mm'); return dirt(im, .3)
def atlas(name, cells):
    W = Image.new('RGBA', (S * 4, S * 4)); [W.paste(c, (i % 4 * S, i // 4 * S)) for i, c in enumerate(cells)]
    for d, n in (('h', 1024), ('m', 1024), ('l', 512)): W.resize((n, n), Image.LANCZOS).save(f'{OUT}/{d}/{name}.webp', quality=80, method=5)
    print(name)
atlas('fachadas', [alu(), grille(alu(curtain=(196, 90, 70))), grille(alu((92, 66, 44)), (40, 40, 40), 1), shutters((58, 104, 120)), shutters((122, 74, 42)), door((116, 70, 40)), door((70, 96, 112), 1), door((150, 150, 146), 1), roll((168, 170, 168)), roll((64, 108, 150)), bar(), ac(), sign('BAR DO SOL', 'cerveja gelada', (190, 34, 28), (255, 236, 190)), sign('MERCADINHO', 'pão • frutas • gás', (34, 110, 62), (255, 240, 120)), mural(0), mural(1)])
atlas('fabrica', [factory(), door((120, 126, 122), 2), door((150, 50, 38), 2), roll((150, 156, 156)), roll((176, 128, 40)), hazard(), warn('ALTA TENSÃO', '!'), warn('INFLAMÁVEL', '!'), panel(), vent(), sign('NEEWHONOR', 'LOGÍSTICA', (24, 30, 40), (240, 186, 66)), sign('SAÍDA', None, (22, 116, 66), (240, 250, 240), 130), number('07', (236, 226, 200)), number('12', (236, 226, 200)), number('3', (236, 226, 200)), sign('USO DE CAPACETE', 'OBRIGATÓRIO', (28, 84, 150), (250, 250, 250))])

# folha de palmeira: deitada, da base (esquerda) para a ponta
im = Image.new('RGBA', (1024, 512), (74, 92, 36, 0)); d = ImageDraw.Draw(im)
for i in range(150):
    t = i / 150; x = 20 + t * 960; L = 250 * min(1, .25 + t * 3) * (1 - t ** 3) + 10
    for s in (-1, 1): c = R.choice([(92, 122, 44), (110, 138, 52), (76, 104, 38), (132, 146, 66)]); d.polygon([(x - 5, 256), (x + 5, 256), (x + L * .55 + R.randint(-14, 14), 256 + s * L * R.uniform(.86, 1))], fill=c + (255,))
d.line((0, 256, 1000, 256), fill=(150, 142, 78, 255), width=9)
for q, n in (('h', 1024), ('m', 512), ('l', 256)): im.resize((n, n // 2), Image.LANCZOS).save(f'{OUT}/{q}/palm.webp', quality=82, method=5)
