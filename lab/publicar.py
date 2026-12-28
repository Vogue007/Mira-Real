#!/usr/bin/env python3
"""Monta a cópia da bancada para publicar fora do site: python3 lab/publicar.py <pasta de saída> <pasta do pacote three 0.170.0>
Texturas dos mapas, modelos e efeitos vão em pacotes .json; o resto é copiado como está.
O Three.js vai junto, na mesma versão do site, para a página não depender de outro endereço."""
import base64, json, pathlib, shutil, sys

root, out = pathlib.Path(__file__).resolve().parent.parent, pathlib.Path(sys.argv[1])
SKIP = {'sw.js', 'config.js', 'wallet.js', 'affiliate.js', 'countries.js', 'showcase.js', 'holo.js', 'clip.js', 'i18n.js', 'intro-landscape.js', 'ar-calibration.js', 'challenge-invites.js'}
code = [f for f in root.glob('*.js') if f.name not in SKIP and not f.name.startswith(('public-', 'nh-', 'kyc-', 'real-'))]
code += [root / n for n in ('nh-hud.js', 'public-map.js', 'public-map-layout.js')]
files = code + list(root.glob('assets/fx/*.webp')) + [root / 'assets/vendor/effekseer/effekseer.min.js', root / 'assets/vendor/meshopt_simplifier.js', root / 'assets/logo.png', root / 'lab/bancada.js']
for f in files:
    to = out / f.relative_to(root); to.parent.mkdir(parents=True, exist_ok=True); shutil.copy(f, to)
three = pathlib.Path(sys.argv[2])
assert json.loads((three / 'package.json').read_text())['version'] == '0.170.0', 'use o three 0.170.0'
CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/'
for n in ['build/three.module.js'] + ['examples/jsm/' + n for n in ('environments/RoomEnvironment.js', 'geometries/RoundedBoxGeometry.js', 'libs/meshopt_decoder.module.js', 'loaders/GLTFLoader.js', 'utils/BufferGeometryUtils.js', 'utils/SkeletonUtils.js')]:
    to = out / 'three' / n; to.parent.mkdir(parents=True, exist_ok=True); shutil.copy(three / n, to)
page = (root / 'lab/index.html').read_text()
old = '{"imports":{"three":"' + CDN + 'build/three.module.js"}}'
assert old in page
(out / 'index.html').write_text(page.replace(old, json.dumps({'imports': {'three': './three/build/three.module.js', CDN: './three/'}})))
PACKS = {f'tex-{d}': f'assets/honor/{d}/*.webp' for d in 'lmh'} | {'modelos': 'models/*.glb', 'pessoas': 'models/chars/*.glb', 'efeitos': 'assets/**/*.[ew][fa][ks]*'}
for name, glob in PACKS.items():
    data = {str(p.relative_to(root)): base64.b64encode(p.read_bytes()).decode() for p in sorted(root.glob(glob)) if name != 'efeitos' or p.suffix in ('.efk', '.wasm')}
    assert data, name
    (out / 'lab' / f'{name}.json').write_text(json.dumps(data))
