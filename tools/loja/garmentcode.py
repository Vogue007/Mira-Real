# Traz UMA peça do GarmentCodeData por vez para a fila da NH Store. Não baixa nada: você baixa a peça na página oficial e aponta a pasta.
# Licença conferida em 2027-01-01 na página oficial (ETH Research Collection): CC BY 4.0 nas duas versões. Exige manter o crédito. O conjunto inteiro tem centenas de GB: pegue só um pedaço de um lote.
# Uso: python3 -I garmentcode.py <pasta da peça> <pasta de saída> --doi 10.3929/ethz-b-000690432 --licenca "CC BY 4.0" --nome "Saia evasê" --tipo bottom --preco 2
# O nome da peça não diz o tipo: veja o arquivo _render_front.png. Não use o simulador NvidiaWarp-GarmentCode (licença não comercial): aqui o pano é ajustado no Blender.
# Sai um molde limpo (molde.obj, em metros, com uv), origem.json e um lote.json para o botão "Importar lote" do painel.
# A peça entra como "importada", sem modelo de vestir: o ajuste aos dois corpos, os pesos e a pintura continuam em roupas.py, e a publicação exige licença e encaixe conferidos.
import sys, os, re, json, glob, hashlib, argparse
CREDITO = 'Korosteleva, Kesdogan, Kemper, Wenninger, Koller, Zhang, Botsch e Sorkine-Hornung (GarmentCodeData, ETH Zurich)'; DOIS = {'10.3929/ethz-b-000673889', '10.3929/ethz-b-000690432'}  # primeira versão e v2, citadas no repositório oficial
def para(t): sys.exit('ERRO: ' + t)
def obj(f):
  V, T, F, FT = [], [], [], []
  for l in open(f, encoding='utf-8', errors='replace'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
    elif p[0] == 'f':
      c = [(x.split('/') + [''])[:2] for x in p[1:]]; i = [int(a) for a, _ in c]; t = [int(b) if b else 0 for _, b in c]
      for k in range(1, len(c) - 1): F.append([i[0] - 1, i[k] - 1, i[k + 1] - 1]); FT.append([t[0] - 1, t[k] - 1, t[k + 1] - 1])
  return V, T, F, FT
def ply(f):  # lê ply de texto ou binário; uv por ponto (s,t / u,v) quando houver
  import struct; b = open(f, 'rb').read(); fim = b.index(b'end_header') + 10; fim = b.index(b'\n', fim) + 1; L = b[:fim].decode('ascii', 'replace').split('\n'); fmt = next(l.split()[1] for l in L if l.startswith('format')); E = []
  for l in L:
    p = l.split()
    if p[:1] == ['element']: E.append([p[1], int(p[2]), []])
    elif p[:1] == ['property']: E[-1][2].append(p[1:])
  C = dict(char='b', int8='b', uchar='B', uint8='B', short='h', int16='h', ushort='H', uint16='H', int='i', int32='i', uint='I', uint32='I', float='f', float32='f', double='d', float64='d'); D = {}
  if fmt == 'ascii':
    it = iter(b[fim:].split()); pega = lambda t: float(next(it))
  else:
    pos = [fim]; e = '<' if 'little' in fmt else '>'
    def pega(t): s = struct.Struct(e + C[t]); v = s.unpack_from(b, pos[0])[0]; pos[0] += s.size; return v
  for nome, n, props in E: D[nome] = [{p[-1]: ([pega(p[2]) for _ in range(int(pega(p[1])))] if p[0] == 'list' else pega(p[0])) for p in props} for _ in range(n)]
  V = [[v['x'], v['y'], v['z']] for v in D['vertex']]; k = next(((a, c) for a, c in (('s', 't'), ('u', 'v'), ('texture_u', 'texture_v')) if a in D['vertex'][0]), None); T = [[v[k[0]], v[k[1]]] for v in D['vertex']] if k else []; F = []
  for f_ in D['face']: i = [int(x) for x in next(x for x in f_.values() if isinstance(x, list))]; F += [[i[0], i[j], i[j + 1]] for j in range(1, len(i) - 1)]
  return V, T, F, F if T else [[-1] * 3 for _ in F]
def main():
  a = argparse.ArgumentParser(); a.add_argument('pasta'); a.add_argument('saida')
  for n in ('doi', 'licenca', 'nome'): a.add_argument('--' + n, required=True)
  a.add_argument('--tipo', required=True, choices=['top', 'bottom', 'shoes']); a.add_argument('--preco', type=float, required=True); a.add_argument('--autor', default=CREDITO); o = a.parse_args()
  if o.doi not in DOIS: para('use a página oficial do GarmentCodeData (DOI ' + ' ou '.join(sorted(DOIS)) + ').')
  if re.search(r'nc|non.?commercial|n[aã]o.?comercial|warp', o.licenca, re.I) or not re.match(r'(cc0|cc by( |-|$)|mit|apache)', o.licenca, re.I): para('a licença "' + o.licenca + '" não serve para vender. Confira na página oficial; o programa não deduz licença.')
  sims = [f for e in ('ply', 'obj') for f in sorted(glob.glob(os.path.join(glob.escape(o.pasta), '**', '*_sim.' + e), recursive=True))]
  if len(sims) != 1: para(f'a pasta precisa ter uma peça só (um arquivo _sim.ply ou _sim.obj). Achei {len(sims)}.')
  f = sims[0]; V, T, F, FT = (ply if f.endswith('.ply') else obj)(f)
  if not F or min(min(t) for t in F) < 0 or max(max(t) for t in F) >= len(V): para('malha vazia ou com índices quebrados.')
  alto = max(v[1] for v in V) - min(v[1] for v in V); esc = .01 if alto > 5 else 1; V = [[x * esc for x in v] for v in V]; aviso = [] if T else ['sem uv: a pintura precisa de um mapa novo']
  if not .05 < alto * esc < 2.2: para(f'altura de {alto * esc:.2f} m não parece uma roupa.')
  h = hashlib.sha256(open(f, 'rb').read()).hexdigest(); ident = re.sub(r'_sim\.\w+$', '', os.path.basename(f)); cod = re.sub(r'[^a-z0-9]+', '-', o.nome.lower().translate(str.maketrans('áàâãéêíóôõúç', 'aaaaeeiooouc'))).strip('-'); os.makedirs(o.saida, exist_ok=True)
  with open(os.path.join(o.saida, 'molde.obj'), 'w') as s:
    s.write(f'# {ident} - {o.autor} - {o.licenca} - https://doi.org/{o.doi}\n'); s.writelines('v %.5f %.5f %.5f\n' % tuple(v) for v in V); s.writelines('vt %.5f %.5f\n' % tuple(t) for t in T)
    for i, t in zip(F, FT): s.write('f ' + ' '.join(f'{x + 1}/{y + 1}' if y >= 0 else str(x + 1) for x, y in zip(i, t)) + '\n')
  origem = dict(id=ident, arquivo=os.path.basename(f), sha256=h, pontos=len(V), triangulos=len(F), altura_m=round(alto * esc, 3), autor=o.autor, licenca=o.licenca, link='https://doi.org/' + o.doi, alteracoes=['conversão para metros', 'faces em triângulos'], avisos=aviso)
  json.dump(origem, open(os.path.join(o.saida, 'origem.json'), 'w'), ensure_ascii=False, indent=1)
  json.dump([dict(sku='GC-' + h[:8].upper(), code=cod, name=o.nome, slot=o.tipo, price_cents=round(o.preco * 100), source_id='garmentcodedata:' + ident, source_url=origem['link'], author=o.autor, license=o.licenca, changes='Molde importado, ainda sem ajuste aos corpos da NH.', fit={}, models={})], open(os.path.join(o.saida, 'lote.json'), 'w'), ensure_ascii=False, indent=1)
  print(f'{ident}: {len(V)} pontos, {len(F)} triângulos, {alto * esc:.2f} m.', *aviso, 'Próximo passo: importar lote.json no painel e ajustar molde.obj em roupas.py.')
main()
