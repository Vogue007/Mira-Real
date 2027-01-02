# Parte de maos.mjs: acha cada vértice da mão no corpo do MakeHuman (CC0) e copia dele os pesos dos dedos.
import json, struct, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from corpo import Corpo, pacote
A, s, entrada, saida = sys.argv[1:5]; d = json.load(open(entrada)); V, mao = np.array(d['V']), np.array(d['mao']); c = Corpo(A, s); m, a = pacote(f'{A}/base.pack')
DEDOS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']; nomes = [b['name'] for b in m['bones']]; dono = np.repeat(np.arange(len(c.V)), np.diff(a['wOff'].astype(int))); usados = np.unique(c.F)
W = np.zeros((len(c.V), 31)); juntas = []  # 0 = resto do corpo; 1 a 15 mão esquerda; 16 a 30 mão direita
for h, L in enumerate('LR'):
  for i in range(5):
    for k in range(3):
      n = f'finger{i + 1}-{k + 1}.{L}'; juntas.append([round(float(x), 5) for x in c.fim[n + '____head']]); q = a['wBone'] == nomes.index(n); np.add.at(W[:, 1 + h * 15 + i * 3 + k], dono[q], a['wVal'][q])
W[:, 0] = np.maximum(0, 1 - W[:, 1:].sum(1)); ids = np.where(mao > .5)[0]; B = c.V[usados]; out = []; pior = 0
for i in ids:
  e = ((B - V[i]) ** 2).sum(1); k = e.argmin(); pior = max(pior, e[k] ** .5); w = W[usados[k]]; o = np.argsort(-w)[:4]; x = w[o] / w[o].sum(); x = np.round(x * 255).astype(int); x[0] += 255 - x.sum()
  if o[0] or x[0] < 255: out.append((int(i), [int(y) for y in o], [int(y) for y in x]))
assert pior < .002, pior  # o corpo mudou de forma ou de tamanho
cab = json.dumps({'vertices': len(V), 'n': len(out), 'dedos': DEDOS, 'juntas': juntas}).encode(); cab += b' ' * (-(4 + len(cab)) % 4)
open(saida, 'wb').write(struct.pack('<I', len(cab)) + cab + np.array([o[0] for o in out], '<u2').tobytes() + np.array([o[1] + o[2] for o in out], 'u1').tobytes()); print(s, len(ids), len(out), 'pior', round(pior * 1000, 2), 'mm')
