// Memória no celular: reduz as texturas dos modelos logo depois de carregar.
import * as THREE from 'three';
export const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
/* Celular: texturas de até `max` px. Sem isso as armas e os personagens somam uns 90 mapas de 1024 px
   (perto de 400 MB abertos), e o iPhone fecha a página ao entrar na arena. */
export async function slim(gltf, max = 512) {
  if (!mobile) return gltf; const seen = new Set();
  gltf.scene.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) for (const k in m) if (m[k] && m[k].isTexture) seen.add(m[k]); });
  const small = new Map(); // a mesma imagem pode servir a mais de uma textura
  for (const t of seen) { const im = t.image; if (!im || !(Math.max(im.width, im.height) > max)) continue;
    if (!small.has(im)) { const k = max / Math.max(im.width, im.height), w = Math.round(im.width * k), h = Math.round(im.height * k); let out = null;
      try { out = await createImageBitmap(im, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) {}
      if (!out || out.width !== w) { out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(im, 0, 0, w, h); }
      small.set(im, out); }
    t.source = new THREE.Source(small.get(im)); t.needsUpdate = true; }
  for (const im of small.keys()) if (im.close) im.close(); // solta a imagem grande
  return gltf;
}
