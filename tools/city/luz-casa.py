# Limpa as duas luzes do apartamento e grava em webp. Uso: python3 luz-casa.py <saida do apartamento.py> <city/assets/casa>. Teto 4, raiz quadrada: a tela desfaz com x² × 4.
import sys, numpy as np, pyoidn; from PIL import Image
for g in 'AB': L = np.load(f'{sys.argv[1]}/luz_{g}.npy').astype(np.float32); D = np.clip(np.asarray(pyoidn.denoise(np.ascontiguousarray(np.nan_to_num(L)), hdr=True)), 0, 4); Image.fromarray((np.sqrt(D / 4) * 255 + .5).astype(np.uint8)).save(f'{sys.argv[2]}/luz{g}.webp', quality=90, method=6)
