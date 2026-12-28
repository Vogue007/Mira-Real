#!/usr/bin/env python3
"""Monta a cópia da bancada para publicar fora do site: python3 lab/publicar.py <pasta de saída>
As texturas dos mapas vão em três arquivos (um por qualidade); o resto é copiado como está."""
import base64, json, pathlib, shutil, sys

root, out = pathlib.Path(__file__).resolve().parent.parent, pathlib.Path(sys.argv[1])
SKIP = {'sw.js', 'config.js', 'wallet.js', 'affiliate.js', 'countries.js', 'showcase.js', 'holo.js', 'clip.js', 'i18n.js', 'intro-landscape.js', 'ar-calibration.js', 'challenge-invites.js'}
code = [f for f in root.glob('*.js') if f.name not in SKIP and not f.name.startswith(('public-', 'nh-', 'kyc-', 'real-'))]
code += [root / n for n in ('nh-hud.js', 'public-map.js', 'public-map-layout.js')]
files = code + list(root.glob('models/*.glb')) + list(root.glob('models/chars/*.glb')) + list(root.glob('assets/fx/*')) + [p for p in root.glob('assets/vendor/effekseer/*') if p.is_file()] + [root / 'assets/vendor/meshopt_simplifier.js', root / 'assets/logo.png', root / 'lab/bancada.js']
for f in files:
    to = out / f.relative_to(root); to.parent.mkdir(parents=True, exist_ok=True); shutil.copy(f, to)
shutil.copy(root / 'lab/index.html', out / 'index.html')
for d in 'lmh':
    tex = {str(p.relative_to(root)): base64.b64encode(p.read_bytes()).decode() for p in sorted((root / 'assets/honor' / d).glob('*.webp'))}
    (out / 'lab' / f'tex-{d}.json').write_text(json.dumps(tex))
