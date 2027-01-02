# Transforma o emblema oficial em contornos para virar escultura 3D. Uso: python3 emblema.py NH_Emblema.webp saida.json
# Saída em unidades de altura = 1, centro na origem, y para cima: {"placa": [polígonos], "ouro": [[contorno, furos...]]}
import sys, json, cv2, numpy as np
from PIL import Image
a = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(np.float32); H, W = a.shape[:2]
al = a[..., 3]; placa = cv2.morphologyEx((al > 128).astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
# peças douradas: contornos em pixels da arte oficial de 1254 px
OURO = [
    [(626, 40), (724, 272), (690, 320), (680, 370), (680, 965), (687, 1000), (626, 1105), (565, 1000), (578, 965), (578, 370), (566, 320), (528, 272)],
    [(118, 200), (368, 292), (582, 603), (582, 822), (320, 476), (340, 545), (340, 852), (522, 1035), (541, 1158), (155, 782), (222, 738), (222, 365)],
    [(1134, 200), (1030, 365), (1030, 738), (1096, 782), (709, 1158), (728, 1035), (907, 855), (907, 655), (700, 762), (698, 626), (907, 522), (907, 350), (880, 298)],
    [(390, 270), (568, 176), (546, 224), (430, 305)], [(686, 176), (858, 272), (853, 450), (810, 494), (810, 296), (706, 232)],
    [(396, 632), (414, 662), (414, 905), (388, 885), (388, 700)], [(866, 700), (866, 885), (843, 905), (843, 715)],
]
def conv(c): return [[round((float(x) - W / 2) / H, 5), round((H / 2 - float(y)) / H, 5)] for x, y in c[:, 0]]
def polys(m, eps, amin):
    cs, h = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); out = []
    for i, c in enumerate(cs):
        if h[0][i][3] >= 0 or cv2.contourArea(c) < amin: continue
        p = [conv(cv2.approxPolyDP(c, eps, True))]; j = h[0][i][2]
        while j >= 0:
            if cv2.contourArea(cs[j]) > amin: p.append(conv(cv2.approxPolyDP(cs[j], eps, True)))
            j = h[0][j][0]
        out.append(p)
    return out
o = {'placa': [p[:1] for p in polys(placa, 2.2, 2000)], 'ouro': [[conv(np.array(c)[:, None])] for c in OURO]}
json.dump(o, open(sys.argv[2], 'w')); print('placa', [len(p[0]) for p in o['placa']], 'ouro', [[len(c) for c in p] for p in o['ouro']])
if len(sys.argv) > 3:
    im = np.zeros((H, W, 3), np.uint8)
    for col, ps in (((60, 60, 60), o['placa']), ((40, 170, 240), o['ouro'])): cv2.fillPoly(im, [np.array([[x * H + W / 2, H / 2 - y * H] for x, y in c], np.int32) for p in ps for c in p], col)
    cv2.imwrite(sys.argv[3], cv2.resize(im, (700, 700)))
