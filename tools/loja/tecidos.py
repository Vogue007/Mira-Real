# Panos da NH para os moldes do GarmentCodeData: cores, estampas e costuras, tudo desenhado por conta aqui. E o catálogo do lote.
from costura import *; from PIL import ImageDraw
def hx(t): c = np.array([int(t[i:i + 2], 16) for i in (0, 2, 4)]) / 255.; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
OURO = hx('ecc46a'); CREME = hx('e9dfca'); BRANCO = hx('dddbd5'); PRETO = hx('17171a'); AREIA = hx('c9b18c'); MARINHO = hx('1b2b4a'); VINHO = hx('5b1524'); CORAL = hx('e2604a'); VERDE = hx('1f5b41'); MENTA = hx('a8d3bd'); CEU = hx('7fb2d6'); TERRA = hx('a4532f'); LILAS = hx('a894cf'); ROSA = hx('e59fb0'); MOSTARDA = hx('d79b2c'); CHUMBO = hx('3b3d44'); PETROL = hx('0f4c5a'); OLIVA = hx('5b5f38'); INDIGO = hx('2c426b')
suave = lambda x, a, b: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, k: a * (1 - np.asarray(k)[..., None]) + np.asarray(b) * np.asarray(k)[..., None]
def onda(x, l, w, s=.0006): d = np.abs((x / l + .5) % 1 - .5) * l; return 1 - suave(d, w / 2 - s, w / 2 + s)  # faixa de largura w a cada l
def azulejo(f, L=1024, sem=3):  # desenho que se repete sem emenda
  im = Image.new('RGB', (L * 3, L * 3)); im.paste(f[0], (0, 0, L * 3, L * 3)); d = ImageDraw.Draw(im); r = np.random.default_rng(sem)
  for tam, forma, cores, n in f[1]:
    for _ in range(n):
      x, y = r.random(2) * L; an = r.random() * 6.28; c = cores[r.integers(len(cores))]; t = tam * L * r.uniform(.8, 1.2)
      for i in range(3):
        for j in range(3): forma(d, x + i * L, y + j * L, t, an, c)
  return np.asarray(im.crop((L, L, 2 * L, 2 * L)).resize((L // 2, L // 2), Image.LANCZOS)) / 255.
def _pt(x, y, a, P): c, s = math.cos(a), math.sin(a); return [(x + px * c - py * s, y + px * s + py * c) for px, py in P]
def folha(d, x, y, t, a, c):
  k = np.linspace(0, 1, 14); w = .26 * np.sin(np.pi * k ** .8); d.polygon(_pt(x, y, a, [(t * i, t * j) for i, j in zip(k, w)] + [(t * i, -t * j) for i, j in zip(k[::-1], w[::-1])]), fill=c); e = tuple(int(v * .62) for v in c); d.line(_pt(x, y, a, [(0, 0), (t * .96, 0)]), fill=e, width=max(2, int(t * .02)))
  for i in np.arange(.15, .85, .1):
    for s in (1, -1): d.line(_pt(x, y, a, [(t * i, 0), (t * (i + .12), s * t * .2 * math.sin(math.pi * min(1, i + .1) ** .8))]), fill=e, width=max(1, int(t * .01)))
def costela(d, x, y, t, a, c):  # folha recortada
  for i in np.linspace(.05, .95, 9):
    for s in (1, -1): l = .42 * math.sin(math.pi * (i * .85 + .1)) * t; d.polygon(_pt(x, y, a, [(t * i - .045 * t, 0), (t * i + .05 * t, 0), (t * i + .16 * t, s * l), (t * i + .08 * t, s * l * 1.02)]), fill=c)
  d.line(_pt(x, y, a, [(-.1 * t, 0), (t, 0)]), fill=c, width=max(3, int(t * .05)))
def flor(d, x, y, t, a, c):
  for i in range(5): k = np.linspace(0, 2 * math.pi, 16); b = a + i * 1.2566; d.polygon([(x + math.cos(b) * t * .28 + math.cos(q) * t * .25, y + math.sin(b) * t * .28 + math.sin(q) * t * .25) for q in k], fill=c, outline=tuple(int(v * .72) for v in c))
  d.ellipse((x - t * .1, y - t * .1, x + t * .1, y + t * .1), fill=(236, 190, 80))
def mancha(d, x, y, t, a, c): r = np.random.default_rng(int(x * 7 + y) % 997); k = np.linspace(0, 6.283, 22)[:-1]; R = t * (1 + .35 * np.sin(k * 2 + a) + .2 * np.sin(k * 3 + 2 * a) + .1 * np.sin(5 * k)); d.polygon([(x + math.cos(q) * s * 1.3, y + math.sin(q) * s * .75) for q, s in zip(k, R)], fill=c)
DES = {'folhagem': ((18, 46, 38), [(.34, folha, [(38, 96, 66), (26, 74, 54), (64, 122, 74)], 16), (.34, costela, [(112, 158, 92), (52, 116, 82)], 9), (.15, flor, [(232, 110, 84), (240, 226, 204)], 7)]), 'hibisco': ((236, 224, 200), [(.24, folha, [(92, 138, 96), (52, 104, 78)], 15), (.26, flor, [(214, 74, 62), (232, 138, 92), (190, 46, 70)], 10)]), 'florzinha': ((27, 40, 74), [(.06, folha, [(112, 150, 116)], 26), (.075, flor, [(238, 226, 206), (226, 150, 160), (236, 196, 106)], 40)]),
  'camuflado': ((86, 90, 58), [(.10, mancha, [(52, 60, 40)], 20), (.08, mancha, [(132, 122, 82)], 16), (.055, mancha, [(28, 30, 26)], 16)]), 'noite': ((20, 20, 24), [(.30, costela, [(52, 52, 60), (38, 38, 46)], 10), (.24, folha, [(196, 156, 82), (46, 46, 54)], 9)])}; CACHE = {}
def desenho(n, U, tam):
  if n not in CACHE: CACHE[n] = azulejo(DES[n])
  T = CACHE[n]; L = len(T); i = (-U[..., 1] / tam * L).astype(int) % L; j = (U[..., 0] / tam * L).astype(int) % L; c = T[i, j]; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def pano(est, a, P, N, M, G, U, ds, db, G0, op):
  u, v = U[..., 0], U[..., 1]; mol = lambda *t: np.isin(G, [20 + i for i, n in enumerate(G0) if any(x in n for x in t)]); um = np.ones(M.shape); fio = ruido(P, 1100) - .5; C = op.get('cores', [PRETO]); base = um[..., None] * C[0]; r = .88 * um; m = 0 * um; h = fio * .0004; tr = .22; nome = est
  alt = np.where(mol('sleeve', 'sl_'), v, P[..., 1])
  if est == 'listra': w = op.get('w', .03); base = mix(base, C[1], onda(alt, w, w * op.get('cheio', .5)))
  elif est == 'listrav': w = op.get('w', .03); base = mix(base, C[1], onda(u, w, w * op.get('cheio', .35)))
  elif est == 'risca': base = mix(base, C[1], onda(u, op.get('w', .022), .0016) * .8)
  elif est == 'tres':  # três faixas largas no peito ou na barra
    y = alt - op['y'] * a.h; [base := mix(base, c, (1 - suave(abs(y - k), .016, .0172))) for k, c in zip((.045, 0, -.045), C[1:4])]
  elif est == 'xadrez': w = op.get('w', .07); A, B = onda(u, w, w * .5), onda(alt, w, w * .5); base = mix(base, C[1], .5 * A + .5 * B); base = mix(base, C[-1], np.maximum(onda(u + w * .5, w, .0026), onda(alt + w * .5, w, .0026)) * .85); tr = .3
  elif est == 'vichy': w = op.get('w', .018); base = mix(base, C[1], .5 * onda(u, w, w / 2) + .5 * onda(alt, w, w / 2))
  elif est == 'pois': w = op.get('w', .035); i = np.floor(v / w); x = (u / w + .5 * (i % 2)) % 1 - .5; y = v / w - i - .5; base = mix(base, C[1], 1 - suave(np.hypot(x, y) * w, op.get('r', .0065) - .0006, op.get('r', .0065) + .0006))
  elif est == 'calcadao': w = op.get('w', .075); f = np.sin(2 * np.pi * (v / w + .32 * np.sin(2 * np.pi * u / (w * 1.9)))); base = mix(base, C[1], suave(f, -.06, .06))
  elif est == 'ziguezague': w = op.get('w', .05); k = (v + abs((u / w) % 1 - .5) * w * 1.0) / w * len(C) % len(C); base = np.array(C)[k.astype(int) % len(C)]
  elif est == 'degrade': y0, y1 = P[..., 1][M].min(), P[..., 1][M].max(); k = suave(P[..., 1] + (ruido(P, 30) - .5) * .05, y0 + (y1 - y0) * .1, y0 + (y1 - y0) * .85); base = mix(um[..., None] * C[1], C[0], k)
  elif est == 'tingido': k = ruido(P, 14, 4) * .6 + ruido(P, 34, 9) * .4; base = mix(mix(base, C[1], suave(k, .38, .52)), C[2], suave(k, .56, .68)); tr = .15
  elif est == 'paineis': o = sorted(range(len(G0)), key=lambda i: op.get('ordem', G0)[i] if 'ordem' in op else G0[i]); cod = {20 + i: C[op['mapa'](G0[i]) % len(C)] if 'mapa' in op else C[o.index(i) % len(C)] for i in range(len(G0))}; base = sum(((G == g)[..., None] * c for g, c in cod.items()), 0 * base)
  elif est == 'jeans':
    sg = (np.sin((u + v) * 2 * np.pi / .0032) * .5 + .5); ds_ = np.exp(-(((abs(P[..., 0]) - .1) / .05) ** 2)) * np.exp(-(((P[..., 1] - (a.cin - .22 * a.h)) / .16) ** 2)) * (N[..., 2] > 0); k = .10 * ruido(P, 90, 2) + .32 * ds_ + .25 * (1 - suave(ds, .002, .012)) * ruido(P, 200, 7) + .2 * (1 - suave(db, .001, .008)); base = mix(base, C[1], np.clip(k, 0, .8)) * (1 + .35 * (ruido(P * [1, .1, 1], 1400, 1)[..., None] - .5)); h = sg * .00035 + fio * .0003; r = .92 * um
  elif est == 'malha': k = np.sin(u * 2 * np.pi / .0075); z = np.sin(v * 2 * np.pi / .0075 + 2.2 * abs(k)); h = k * .0011 + z * .0005; base = base * (1 + .14 * k + .08 * z)[..., None]; r = .96 * um; tr = .3
  elif est == 'couro': g = ruido(P, 260, 3) * ruido(P, 520, 5); h = -g * .0011; r = .36 + .25 * g; tr = .12
  elif est == 'cetim': r = .34 * um; h = fio * .0001; tr = .06
  elif est == 'linho': f = ruido(P * [1, .12, 1], 900, 1) + ruido(P * [.12, 1, .12], 900, 2) - 1; base = base * (1 + .2 * f[..., None]); h = f * .0005; r = .93 * um; tr = .1
  elif est == 'moletom': h = fio * .0007; r = .96 * um; tr = .3
  elif est == 'paete': w = .011; i = np.floor(v / (w * .5)); x = (u / w + .5 * (i % 2)) % 1 - .5; y = (v / (w * .5) - i) * .5; d = np.hypot(x, y - .55); b = ruido(np.stack([np.floor(u / w + .5 * (i % 2)) * 1.7, i * 1.3, um], -1), 1, 5); base = base * (.55 + .8 * b)[..., None] * (1 - .6 * suave(d, .42, .56))[..., None]; h = -d * .0016; r = .22 + .16 * b; m = .85 * um; tr = 0
  elif est == 'estampa': base = desenho(op['des'], U, op.get('tam', .42)); tr = .18
  c = base * (1 + tr * fio * 2)[..., None]; det = mol('wb_', 'cuff_f', 'cuff_b', 'collar', 'hood') & ~mol('skirt')
  if 'det' in op: c = mix(c, op['det'] * (1 + .2 * fio)[..., None], det); m = np.where(det, 0, m); r = np.where(det, .9, r); k = np.sin(u * 2 * np.pi / .006) * op.get('canelado', 0); h = np.where(det, k * .0009 + fio * .0003, h); c = mix(c, c * .72, det * (k < -.4))
  if 'faixa' in op:  # listra lateral da calça, sobre a costura de fora
    t, ang, rr = a.perna(P); w = rr * np.sin(ang); f = (np.cos(ang) > 0) & ~det; c = mix(c, op['faixa'], (1 - suave(abs(w), .0165, .0175)) * f); c = mix(c, C[0], (1 - suave(abs(w), .0035, .0042)) * f)
  c = c * (1 - .45 * (1 - suave(ds, .0006, .0028)))[..., None]; h = h - .0011 * (1 - suave(ds, .0004, .0024))  # vinco da costura
  if 'ponto' in op:
    tr_ = (np.sin((P[..., 0] + P[..., 1] + P[..., 2]) * 2 * np.pi / .0065) > -.6); l = np.zeros(M.shape); [l := np.maximum(l, 1 - suave(abs(ds - k), .0006, .0012)) for k in op.get('linhas', (.005,))]; l = np.maximum(l, 1 - suave(abs(db - op.get('bainha', .018)), .0006, .0012)) * tr_; c = mix(c, op['ponto'], l * .8); h = h + l * .0005; r = np.where(l > .5, .6, r)
  else: l = 1 - suave(abs(db - .016), .0008, .002); c = c * (1 - .18 * l)[..., None]; h = h - l * .0004
  if 'vivo' in op: k = 1 - suave(db, .0055, .0065); c = mix(c, op['vivo'], k); r = np.where(k > .5, .6, r); h = h + k * .0006
  if 'emb' in op:
    from roupas import decalque
    for x, y, t, fr in op['emb']: d, al = decalque(P, N, x * a.h, (a.cin if op.get('emb_cin') else a.neck) - y * a.h, t, fr); al = al * ~mol('sleeve', 'hood', 'collar'); c = mix(c, d ** 2.2, al); m = np.maximum(m * (1 - al), al * .8); r = r * (1 - al) + .36 * al
  return c, r, m, h
PEITO = [(.085, .13, .05, True)]
def it(tipo, ident, nome, preco, col, pano, **op): return dict(tipo=tipo, id='rand_' + ident, nome=nome, preco=preco, col=col, pano=pano, op=op)
K, Z, S = 'cima', 'calca', 'saia'
CATALOGO = {
  # Ateliê Livre: as três primeiras peças que passaram no importador, mais as de corte marcante
  'blusa-manga-asa-folhagem': it(K, '05H6WP8PJX', 'Blusa manga asa folhagem', 3, 'atelie-livre', 'estampa', des='folhagem', tam=.45, det=VERDE),
  'top-assimetrico-dourado': it(K, '05V1M7JE75', 'Top assimétrico dourado', 4, 'atelie-livre', 'paete', cores=[OURO]),
  'calca-alfaiataria-risca': it(Z, '033UAN6C0K', 'Calça de alfaiataria risca de giz', 3, 'atelie-livre', 'risca', cores=[CHUMBO, BRANCO], det=CHUMBO),
  'blusa-sino-vinho': it(K, '081MV5EEY1', 'Blusa manga sino vinho', 3, 'atelie-livre', 'cetim', cores=[VINHO], vivo=OURO),
  'blusa-babado-noite': it(K, '0RQO95EAHS', 'Blusa babado noite', 3, 'atelie-livre', 'estampa', des='noite', tam=.4, det=PRETO),
  'calca-sino-terra': it(Z, '03LNDEDZ4V', 'Calça boca de sino terra', 3, 'atelie-livre', 'paineis', cores=[TERRA, CREME], mapa=lambda n: int('cuff' in n), det=MOSTARDA, ponto=CREME),
  'calca-recortes-marinho': it(Z, '0UC03JF1K9', 'Calça de recortes marinho', 3, 'atelie-livre', 'paineis', cores=[MARINHO, CEU], mapa=lambda n: int('cuff' in n), ponto=BRANCO),
  'saia-nesgas-rubi': it(S, '0FUK57R27A', 'Saia de nesgas rubi', 3, 'atelie-livre', 'paineis', cores=[VINHO, CORAL], mapa=lambda n: int(n.startswith('ins_')), vivo=OURO),
  'saia-longa-nesgas-petroleo': it(S, '00272TLN77', 'Saia longa de gomos petróleo', 3, 'atelie-livre', 'paineis', cores=[PETROL, MENTA, CREME], det=PETROL),
  'saia-babados-por-do-sol': it(S, '0BIDM6TIAX', 'Saia de babados pôr do sol', 3, 'atelie-livre', 'paineis', cores=[hx('7c2f4e'), hx('c34a4f'), hx('e8784a'), hx('f0a656'), hx('f6d184')], mapa=lambda n: int(n[-1]) if n[-1].isdigit() else 0, det=hx('7c2f4e')),
  # Carioca
  'camiseta-calcadao': it(K, '0BD7LUHV2Q', 'Camiseta calçadão', 2, 'carioca', 'calcadao', cores=[BRANCO, PRETO], det=PRETO),
  'regata-bicolor-marinho': it(K, '00YVGU3QQB', 'Regata bicolor marinho', 2, 'carioca', 'linho', cores=[BRANCO], det=MARINHO, vivo=MARINHO, emb=PEITO),
  'regata-hibisco': it(K, '0RZQHNS0CK', 'Regata hibisco', 2, 'carioca', 'estampa', des='hibisco', tam=.4, det=CORAL),
  'bermuda-areia-vivo': it(Z, '09PCZADAJH', 'Bermuda areia', 2, 'carioca', 'linho', cores=[AREIA], det=hx('8d6f4a'), ponto=hx('6e5335')),
  'bermuda-hibisco': it(Z, '0DTF8ROJZ9', 'Bermuda hibisco', 2, 'carioca', 'estampa', des='hibisco', tam=.4, det=CORAL),
  'bermuda-longa-listrada': it(Z, '0IAM44LEF5', 'Bermuda longa listrada', 2, 'carioca', 'listrav', cores=[CREME, CEU], w=.02, det=CREME),
  'saia-rodada-pois': it(S, '0B05FP4JN6', 'Saia rodada de bolinhas', 2, 'carioca', 'pois', cores=[CORAL, CREME], det=CORAL),
  'saia-evase-folhagem': it(S, '0VHYGTSSZX', 'Saia evasê folhagem', 2, 'carioca', 'estampa', des='folhagem', tam=.45),
  'saia-calcadao': it(S, '0P58K40V2E', 'Saia calçadão', 2, 'carioca', 'calcadao', cores=[BRANCO, PRETO], w=.06, det=PRETO),
  # Rua
  'camiseta-nh-chumbo': it(K, '0LB0U8AY1Y', 'Camiseta NH manga média', 2, 'rua', 'moletom', cores=[CHUMBO], det=PRETO, canelado=1, emb=PEITO + [(0, .24, .2, False)]),
  'colete-preto-nh': it(K, '05QEDBMMEA', 'Colete preto NH', 2, 'rua', 'couro', cores=[PRETO], vivo=OURO, emb=[(0, .31, .13, False)]),
  'regata-gola-alta-oliva': it(K, '100YJM10YC', 'Regata gola alta canelada', 2, 'rua', 'malha', cores=[OLIVA], det=OLIVA * .7, canelado=1),
  'blusa-cinturada-lilas': it(K, '0PZJ9VXRT1', 'Blusa cinturada lilás', 3, 'rua', 'moletom', cores=[LILAS], det=LILAS * .7, canelado=1, emb=PEITO),
  'blusa-college': it(K, '02HUVIVTBC', 'Blusa college', 3, 'rua', 'paineis', cores=[VERDE, CREME], mapa=lambda n: int('sleeve' in n), det=MOSTARDA, canelado=1, emb=PEITO),
  'calca-jogger-camuflada': it(Z, '0V8FSF2HX9', 'Jogger camuflada', 3, 'rua', 'estampa', des='camuflado', tam=.5, det=hx('22251c'), canelado=1),
  'calca-reta-jeans': it(Z, '0O7PLS46E4', 'Calça reta jeans', 3, 'rua', 'jeans', cores=[INDIGO, CEU], ponto=MOSTARDA, linhas=(.006,)),
  'calca-esportiva-faixa': it(Z, '0VEAKWKP2H', 'Calça esportiva com faixa', 2, 'rua', 'cetim', cores=[MARINHO], faixa=BRANCO),
  'calca-jeans-clara': it(Z, '0GAH8DYYH7', 'Calça larga jeans clara', 3, 'rua', 'jeans', cores=[hx('6c8fb5'), hx('c5d5e2')], det=hx('6c8fb5'), ponto=CREME, linhas=(.006,)),
  'bermuda-tingida': it(Z, '03S0N1NDOT', 'Bermuda tingida', 2, 'rua', 'tingido', cores=[PETROL, LILAS, CREME]),
  # Cidade
  'blusa-bufante-vichy': it(K, '01D0ITIS98', 'Blusa bufante vichy', 3, 'cidade', 'vichy', cores=[BRANCO, CORAL], det=CORAL),
  'blusa-princesa-florzinha': it(K, '0R4163NLAA', 'Blusa manga princesa florida', 3, 'cidade', 'estampa', des='florzinha', tam=.3, det=MARINHO),
  'blusa-decote-mostarda': it(K, '0ZFJUADVCA', 'Blusa decote V mostarda', 2, 'cidade', 'linho', cores=[MOSTARDA], det=MOSTARDA * .7),
  'regata-gola-xale': it(K, '038ROZC0KR', 'Regata gola xale', 2, 'cidade', 'malha', cores=[CREME], det=AREIA),
  'camisa-solta-xadrez': it(K, '070KTTPZZR', 'Blusa solta xadrez', 3, 'cidade', 'xadrez', cores=[VINHO, PRETO, CREME], det=PRETO),
  'saia-lapis-fenda': it(S, '0GD66BD9JE', 'Saia lápis com fenda', 2, 'cidade', 'risca', cores=[PRETO, OURO]),
  'saia-tubo-xadrez': it(S, '0H0SI2N1FL', 'Saia curta xadrez', 2, 'cidade', 'xadrez', cores=[MOSTARDA, PRETO, CREME], w=.06),
  'saia-barrado-listras': it(S, '06H0YQZTUN', 'Saia de barrado listrado', 2, 'cidade', 'paineis', cores=[MARINHO, CREME, CORAL], mapa=lambda n: int(n[-1]) if n[-1].isdigit() else 0),
  'saia-peplum-couro': it(S, '0LEE5H5N9U', 'Saia peplum preta', 3, 'cidade', 'couro', cores=[PRETO], det=PRETO, vivo=OURO),
  'saia-degrade-ceu': it(S, '0JVP1JTR35', 'Saia rodada degradê', 2, 'cidade', 'degrade', cores=[MARINHO, CEU], det=MARINHO),
  # segundo lote
  'regata-gola-padre-oliva': it(K, '09BRZNB13T', 'Regata gola padre oliva', 2, 'cidade', 'linho', cores=[OLIVA], vivo=CREME),
  'colete-alongado-risca': it(K, '0KRX4GZ1PF', 'Colete alongado risca de giz', 3, 'cidade', 'risca', cores=[MARINHO, CREME], det=MARINHO),
  'blusa-canoa-petroleo': it(K, '0MBKM6ZVHD', 'Blusa manga larga petróleo', 3, 'atelie-livre', 'cetim', cores=[PETROL], vivo=OURO),
  'blusa-fofa-rosa': it(K, '0ZRV78AD1S', 'Blusa manga fofa rosa', 2, 'carioca', 'pois', cores=[ROSA, BRANCO], r=.0045, w=.028, det=ROSA * .75),
  'camiseta-tingida': it(K, '009F2UX7Q7', 'Camiseta tingida', 2, 'rua', 'tingido', cores=[LILAS, CEU, CREME], det=LILAS * .6),
  'top-quadrado-jeans': it(K, '0GV5N1HBNA', 'Top quadrado jeans', 2, 'rua', 'jeans', cores=[INDIGO, CEU], ponto=MOSTARDA, linhas=(.005,)),
  'regata-solta-degrade': it(K, '064YZY8MB9', 'Regata solta degradê', 2, 'carioca', 'degrade', cores=[CORAL, MOSTARDA]),
  'top-listras-finas': it(K, '088BEMTECK', 'Top de listras finas', 2, 'carioca', 'listra', cores=[CREME, VERDE], w=.018, cheio=.4, vivo=VERDE),
  'blusa-solta-hibisco': it(K, '0I3JWVNKOR', 'Blusa solta hibisco', 3, 'carioca', 'estampa', des='hibisco', tam=.45, det=VERDE),
  'colete-camuflado': it(K, '0DCV7LDCQW', 'Colete camuflado', 2, 'rua', 'estampa', des='camuflado', tam=.45, vivo=hx('22251c')),
  'top-gola-alta-prata': it(K, '0OMTNVZRXS', 'Top gola alta prata', 4, 'atelie-livre', 'paete', cores=[hx('b9bdc6')]),
  'regata-nh-branca': it(K, '0T071CSSTD', 'Regata NH branca', 2, 'rua', 'malha', cores=[BRANCO], vivo=PRETO, emb=PEITO),
  'blusa-um-ombro-vinho': it(K, '0UO396SQIC', 'Blusa de uma manga vinho', 3, 'atelie-livre', 'paineis', cores=[VINHO, CORAL], mapa=lambda n: int('sleeve' in n), det=VINHO),
  'calca-curta-folhagem': it(Z, '0HW1XDQZ81', 'Calça curta folhagem', 3, 'carioca', 'estampa', des='folhagem', tam=.45, det=VERDE),
  'calca-curta-vinho': it(Z, '0RHN7VGVTI', 'Calça curta vinho', 2, 'cidade', 'linho', cores=[VINHO], ponto=ROSA),
  'bermuda-ciclista-nh': it(Z, '0S7BU5E9OT', 'Bermuda ciclista com faixa', 2, 'rua', 'moletom', cores=[CHUMBO], faixa=MOSTARDA),
  'short-rodado-vichy': it(Z, '09XAZHG0FO', 'Short rodado vichy', 2, 'carioca', 'vichy', cores=[BRANCO, CEU], det=CEU),
  'bermuda-larga-listras': it(Z, '0YXH4DAQ4G', 'Bermuda larga de listras', 2, 'rua', 'listrav', cores=[PRETO, MOSTARDA], w=.045, cheio=.12, det=PRETO),
  'saia-rodada-florzinha': it(S, '0XQUL9KF10', 'Saia rodada florida', 2, 'cidade', 'estampa', des='florzinha', tam=.3, det=MARINHO),
  'saia-pontas-oliva': it(S, '0KBRJXNO94', 'Saia de pontas oliva', 3, 'atelie-livre', 'paineis', cores=[OLIVA, MOSTARDA], mapa=lambda n: int(n.startswith('ins_')), det=OLIVA),
  'saia-curta-recortes': it(S, '0PEUK2O9SL', 'Saia curta de recortes', 2, 'rua', 'paineis', cores=[PRETO, BRANCO], mapa=lambda n: int(n.startswith('ins_')), det=PRETO),
  'saia-midi-chamas': it(S, '0VM034LQHD', 'Saia midi chamas', 3, 'atelie-livre', 'paineis', cores=[CHUMBO, CORAL], mapa=lambda n: int(n.startswith('ins_')), det=CHUMBO),
  'saia-fenda-hibisco': it(S, '04IZ9D2TDR', 'Saia com fenda hibisco', 2, 'carioca', 'estampa', des='hibisco', tam=.42),
  'saia-reta-jeans': it(S, '0GR5JVJM1A', 'Saia reta jeans', 3, 'rua', 'jeans', cores=[INDIGO, CEU], ponto=MOSTARDA, linhas=(.006,)),
  'saia-justa-noite': it(S, '08FVRJHYW1', 'Saia justa noite', 2, 'atelie-livre', 'estampa', des='noite', tam=.38),
  'saia-linho-areia': it(S, '07NCQBD9U7', 'Saia de linho areia', 2, 'cidade', 'linho', cores=[AREIA], ponto=CREME),
  'saia-midi-listrada': it(S, '10F26UO0D0', 'Saia midi listrada', 2, 'carioca', 'listra', cores=[BRANCO, PETROL], w=.05, cheio=.5),
  'saia-curta-couro-vinho': it(S, '09G0GF4SV1', 'Saia curta couro vinho', 3, 'rua', 'couro', cores=[VINHO], det=VINHO),
  'saia-babado-xadrez': it(S, '0ATB769JOR', 'Saia xadrez com babado', 3, 'cidade', 'xadrez', cores=[VINHO, PRETO, CREME], w=.06),
  'saia-gomos-lilas': it(S, '022JCPBWO6', 'Saia de gomos lilás', 2, 'carioca', 'paineis', cores=[LILAS, CREME, MENTA], det=LILAS),
  'saia-pontas-dourada': it(S, '01QWX6A72G', 'Saia de pontas dourada', 4, 'atelie-livre', 'cetim', cores=[OURO]),
}
COLECAO = {'atelie-livre': 'Ateliê Livre', 'carioca': 'Carioca', 'rua': 'Rua', 'cidade': 'Cidade'}
if __name__ == '__main__':  # python3 tecidos.py: refaz acervo.json, que as miniaturas e o lote leem
  import json, os
  json.dump({k: dict(id=v['id'], nome=v['nome'], preco=v['preco'], col=v['col'], colecao=COLECAO[v['col']], slot='top' if v['tipo'] == 'cima' else 'bottom') for k, v in CATALOGO.items()}, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'acervo.json'), 'w'), ensure_ascii=False, indent=1); print(len(CATALOGO), 'peças')
