#!/usr/bin/env python3
"""Monta a pista sozinha, sem lobby nem cidade, para dirigir fora do site: python3 publicar.py <pasta de saída> <pasta do pacote three 0.170.0>
Os modelos vão em um pacote .json e o three.js vai junto. Os tempos ficam só no aparelho."""
import base64, json, pathlib, shutil, sys
root, out, three = pathlib.Path(__file__).resolve().parents[2], pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
assert json.loads((three / 'package.json').read_text())['version'] == '0.170.0', 'use o three 0.170.0'
def leva(f, to): to.parent.mkdir(parents=True, exist_ok=True); shutil.copy(f, to)
for f in [*root.glob('pista/*.js'), *root.glob('pista/*.css'), *root.glob('pista/assets/*'), root / 'city/scene.js', root / 'city/layout.js', *(root / 'city/assets/tex' / n for n in ('ceu.webp', 'folhas.webp')), *(root / 'assets' / n for n in ('bc-700i.ttf', 'dm-400.ttf', 'dm-700.ttf'))]: leva(f, out / f.relative_to(root))
CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/'
for n in ['build/three.module.js', *('examples/jsm/' + n for n in ('libs/meshopt_decoder.module.js', 'loaders/GLTFLoader.js', 'utils/BufferGeometryUtils.js'))]: leva(three / n, out / 'three' / n)
(out / 'pacote.json').write_text(json.dumps({n: base64.b64encode((root / n).read_bytes()).decode() for n in ('city/assets/plantas.glb', 'city/assets/feitos.glb', 'city/assets/veiculos/cupe.glb')}))
(out / 'index.html').write_text('''<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Pista da Baía</title><meta name="claude:search" content="Jogo de corrida 3D no navegador: uma volta cronometrada em um cupê vermelho, numa pista à beira da baía ao pôr do sol, com morro, palmeiras e ponte iluminada. Dirige com botões na tela ou com WASD e tenta ouro, prata ou bronze. Contra o relógio, time attack."><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<script type="importmap">''' + json.dumps({'imports': {'three': './three/build/three.module.js', CDN: './three/'}}) + '''</script>
<style>@font-face{font-family:BC;src:url(assets/bc-700i.ttf)}@font-face{font-family:DM;src:url(assets/dm-400.ttf)}html,body{margin:0;height:100%;background:#0b0a10;color:#f7f4ee;font:16px/1.45 DM,system-ui}main{display:grid;place-content:center;justify-items:center;gap:14px;height:100%;padding:0 20px;text-align:center;background:linear-gradient(#08080e77,#08080edd),url(pista/assets/abertura.webp) center/cover}h1{margin:0;font:700 52px/1 BC;text-transform:uppercase}p{margin:0;max-width:34em}button{font:700 17px DM;min-height:50px;padding:0 30px;border-radius:10px;border:0;background:#f6b73c;color:#1a1104}button:focus-visible{outline:3px solid #ffdc91;outline-offset:2px}</style></head>
<body><main><h1>Pista da Baía</h1><p>Versão de teste. No celular, use deitado. Os tempos ficam guardados só neste aparelho.</p><button id="abrir" type="button">Entrar na pista</button><p id="msg" role="status"></p></main>
<script type="module">
// Os modelos 3D vêm em um pacote; quem pede um .glb recebe o pedaço certo.
const base = new URL('./', location.href).href, original = window.fetch.bind(window), bytes = b => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }; let pacote = null;
const blobs = new Map(), cria = URL.createObjectURL.bind(URL), solta = URL.revokeObjectURL.bind(URL); URL.createObjectURL = b => { const u = cria(b); blobs.set(u, b); return u; }; URL.revokeObjectURL = u => { blobs.delete(u); solta(u); }; // algumas páginas não deixam buscar endereços blob:
window.fetch = async (q, o) => { const u = typeof q === 'string' ? q : q.url || String(q); if (blobs.has(u)) return new Response(blobs.get(u)); const m = /\\/(city\\/assets\\/[^?]+\\.glb)$/.exec(new URL(u, base).pathname); if (!m) return original(q, o); pacote ||= original(base + 'pacote.json').then(r => { if (!r.ok) throw Error('pacote'); return r.json(); }); pacote.catch(() => { pacote = null; }); const p = (await pacote)[m[1]]; return p ? new Response(bytes(p)) : new Response('', { status: 404 }); };
const b = document.getElementById('abrir'), msg = document.getElementById('msg');
b.onclick = async () => { b.disabled = true; msg.textContent = 'Abrindo…'; try { const { abrePista } = await import('./pista/pista.js?v=1'); window.__pista = abrePista({ sairTexto: 'Sair da pista', onClose: () => { b.disabled = false; b.focus(); } }); msg.textContent = ''; } catch (e) { console.error(e); b.disabled = false; msg.textContent = 'Não consegui abrir. Confira a internet e tente de novo.'; } };
</script></body></html>''')
print(sum(f.stat().st_size for f in out.rglob('*') if f.is_file()) >> 10, 'KB', len([f for f in out.rglob('*') if f.is_file()]), 'arquivos')
