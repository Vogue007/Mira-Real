# Liga o corpo neutro do GarmentCodeData aos corpos da NH: o mesmo ponto da pele nos dois. Serve para levar uma roupa de um corpo ao outro.
# Uso: python3 -I registro.py <ara3d-data/package/assets> <mean_all.obj> <saida.npz>
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from corpo import *; from scipy.spatial import cKDTree; from scipy.sparse import coo_matrix, identity, diags; from scipy.sparse.linalg import splu
# juntas do corpo neutro, lidas dos cortes da malha e das medidas do conjunto (metros)
ALVO = {'Hips': (0, .90, -.03), 'Spine': (0, .98, -.02), 'Spine1': (0, 1.06, -.015), 'Spine2': (0, 1.14, -.02), 'Neck': (0, 1.455, -.02), 'Head': (0, 1.545, .01), 'Shoulder': (.025, 1.40, -.01), 'Arm': (.185, 1.385, -.03), 'ForeArm': (.37, 1.19, -.035), 'Hand': (.555, 1.0, .01), 'UpLeg': (.095, .885, -.01), 'Leg': (.115, .48, -.01), 'Foot': (.115, .075, -.045), 'ToeBase': (.125, .03, .08)}
def malha(f):
  V, F = [], []
  for l in open(f):
    p = l.split()
    if p and p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p and p[0] == 'f': F.append([int(x.split('/')[0]) - 1 for x in p[1:4]])
  return np.array(V), np.array(F)
def registra(c, N, FN, voltas=40):
  J = c.J; T = np.array([(np.array(ALVO[b.replace('Left', '').replace('Right', '')]) * ([-1, 1, 1] if 'Right' in b else 1)) for b in OSSOS]); us = np.unique(c.F); V, W = c.V[us], c.W[us]; FI = np.searchsorted(us, c.F)
  mao = W[:, [OSSOS.index(x) for x in ('LeftHand', 'RightHand')]].sum(1) > .4; cab = W[:, OSSOS.index('Head')] > .5; livre = ~mao & ~cab
  A = np.zeros((22, 4, 3))  # uma transformação por osso, juntas coladas
  filho = {i: next((k for k in range(22) if PAI[k] == i and (OSSOS[i] not in ('Spine2', 'Hips') or k in (4, 1))), None) for i in range(22)}
  for i in range(22):
    k = filho[i]; a, b = (J[i], T[i]); R = np.eye(3)
    if k:
      u, v = J[k] - J[i], T[k] - T[i]; e = np.linalg.norm(v) / np.linalg.norm(u); u, v = u / np.linalg.norm(u), v / np.linalg.norm(v); x = np.cross(u, v); K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]]); R = np.eye(3) + K + K @ K / (1 + u @ v); R = R @ (np.eye(3) + (e - 1) * np.outer(u, u))
    elif PAI[i] >= 0: R = A[PAI[i]][:3].T * 1.
    A[i, :3] = R.T; A[i, 3] = b - R @ a
  P0 = A.copy(); h = np.concatenate([V, np.ones((len(V), 1))], 1); B = (W[:, :, None] * h[:, None]).reshape(len(V), 88); arv = cKDTree(N); nn = normais(N, FN); X = B @ A.reshape(88, 3)
  Tn = np.concatenate([FI[:, [0, 1, 2]], FI[:, [0, 2, 3]]])
  L = np.concatenate([np.kron(np.eye(22)[i] - np.eye(22)[PAI[i]], [*J[i], 1])[None] for i in range(1, 22)]); S = np.array([1, 1, 1, .0]); mu = np.tile(S, 22)
  def perto(X, k=12):
    n = normais(X, Tn); d, i = arv.query(X, k); q = d + .05 * (1 - np.einsum('ik,ijk->ij', n, nn[i])); j = i[np.arange(len(X)), q.argmin(1)]; off = np.einsum('ij,ij->i', N[j] - X, nn[j]); return X + nn[j] * off[:, None] * .0 + (N[j] - X), np.einsum('ij,ij->i', n, nn[j])
  for it in range(voltas):
    C, al = perto(X); w = livre * np.clip(al, 0, 1) * (np.linalg.norm(C - X, axis=1) < (.12 if it < 15 else .05)); M = (B * w[:, None]).T @ B + 4000 * L.T @ L + np.diag(mu) * (40 if it < 20 else 8); A = np.linalg.solve(M, (B * w[:, None]).T @ C + np.diag(mu) @ P0.reshape(88, 3) * (40 if it < 20 else 8)).reshape(22, 4, 3); X = B @ A.reshape(88, 3)
  e = np.sort(np.concatenate([FI[:, [0, 1]], FI[:, [1, 2]], FI[:, [2, 3]], FI[:, [3, 0]]]), 1); e = np.unique(e, axis=0); n = len(V); G = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); La = identity(n) - diags(1 / np.asarray(G.sum(1)).ravel()) @ G; D = np.zeros_like(X)
  for it, r in enumerate((200, 60, 20, 8, 4, 4)):  # o resto, ponto a ponto, com a pele lisa
    C, al = perto(X + D); w = livre * (al > .3) * (np.linalg.norm(C - X - D, axis=1) < .04); D = splu((diags(w + 1e-3) + r * La.T @ La).tocsc()).solve(np.asarray((w[:, None]) * (C - X)))
  Y = X + D; d = arv.query(Y[livre])[0]; print(c.sexo, 'distância ao corpo neutro: média %.1f mm, 95%% %.1f mm, máxima %.1f mm' % (d.mean() * 1e3, np.percentile(d, 95) * 1e3, d.max() * 1e3)); return us, Y
if __name__ == '__main__':
  A_, f, o = sys.argv[1:4]; N, FN = malha(f); R = {}
  for s in 'mf': us, Y = registra(Corpo(A_, s), N, FN); R['i_' + s] = us; R['y_' + s] = Y
  np.savez_compressed(o, N=N, FN=FN, **R)
