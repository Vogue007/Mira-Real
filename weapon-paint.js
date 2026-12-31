// Pintura das armas: o desenho da skin é projetado no corpo da arma (lado e topo), por cima do relevo original.
// Não muda a forma, a animação, a mira nem o dano. Miras, vidros, cano, empunhadura e balas ficam como são.
// Os desenhos ficam em assets/skins/pintura/NN.webp (ver tools/skins/padroes.py) e os ajustes em skins-catalog.js.
import * as THREE from 'three';
const DIR = new URL('./assets/skins/pintura/', import.meta.url).href;
// peças que nunca recebem tinta (pelo nome do material do arquivo)
const SKIP = /glass|bubble|reticle|sight|holo|base\.001|bullet|laser|barrel|muzzle|suppressor|gas_block|grip|hand_d|glove/i;
// Áreas protegidas dentro de peças únicas, em metros: [frente mín, frente máx, altura mín, altura máx]. Frente = para onde o cano aponta.
// motif: [frente, altura, largura] do desenho principal na lateral; fit: tamanho do desenho repetido (menor nas armas curtas)
export const BODY = {
  pistol: { keep: [[-.12, -.054, .0535, .1], [-.108, -.077, .033, .05]], motif: [.016, .032, .1], fit: .55 },
  rifle: { keep: [[.187, .5, -.1, .12], [-.15, -.09, .061, .12], [-.185, -.1, -.11, -.015]], motif: [-.067, .031, .15] },
  sniper: { keep: [[-.19, .145, .034, .13], [.275, .5, -.1, .1], [-.185, -.125, -.12, -.034]], motif: [-.099, -.007, .16] },
  mpistol: { keep: [[-.09, -.066, .0705, .1]], motif: [-.013, .05, .1], fit: .5 },
  smg: { keep: [[-.13, -.06, -.1, 0]], motif: [-.032, .047, .17] },
  carbine: { keep: [], motif: [-.034, .037, .21] },
};
export const entry = code => (window.NHSKINS || []).find(s => s.code && s.code === code && s.paint) || null;
const texs = new Map(), blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
function tex(name, rep) {
  if (!texs.has(name)) texs.set(name, new THREE.TextureLoader().loadAsync(DIR + name + '.webp').then(t => {
    t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  }).catch(e => { texs.delete(name); throw e; }));
  return texs.get(name);
}
// carrega os desenhos da skin (só os dela); devolve null para a arma original
export async function load(code) {
  const S = entry(code); if (!S) return null;
  const [map, motif] = await Promise.all([tex(S.num, true), S.paint.motif ? tex(S.num + '_d') : blank]); return { S, map, motif };
}
// O mesmo desenho em tamanho pequeno, para a arma dos outros jogadores: de longe não se nota, ocupa pouca memória e entra no meio da partida sem travar a imagem.
async function small(name, rep) {
  const im = new Image(); im.src = DIR + name + '.webp'; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(im, 0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export async function loadSmall(code) {
  const S = entry(code); if (!S) return null;
  const [map, motif] = await Promise.all([small(S.num, true), S.paint.motif ? small(S.num + '_d') : blank]); return { S, map, motif };
}
export const sample = () => ({ S: { code: '-', paint: { size: .3, rough: .5, metal: .5 } }, map: blank, motif: blank }); // só para preparar o programa da placa de vídeo no carregamento
// Material pintado para a cópia de uma peça (src = peça da arma original, base = material da cópia). Um só para todos que usam a mesma skin.
const others = new WeakMap();
export function forCopy(src, base, key, P) {
  const g = src.userData.orig || src.material; if (!paintable(src) || !g.map || g.transparent || SKIP.test(g.name || '')) return base;
  if (!others.has(src)) others.set(src, new Map()); const all = others.get(src), id = P.S.code; if (!all.has(id)) all.set(id, material(base, src, key, P)); return all.get(id);
}
export function forget() { texs.clear(); } // larga os desenhos vistos na prévia; quem está usando algum fica com o seu
// brilho médio da textura original: serve para manter arranhões e sombras sem escurecer a pintura
const lums = new WeakMap();
function avg(t) {
  const im = t && t.image; if (!im) return .05; if (lums.has(t)) return lums.get(t); let v = .05;
  try { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { const l = (d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722) / 255; if (l > .02) { s += l ** 2.2; n++; } } if (n) v = Math.max(.004, s / n); } catch (e) {}
  lums.set(t, v); return v;
}
const toGun = new WeakMap(); // posição de cada peça na arma parada: a tinta não escorrega quando o carregador se mexe
function rest(mesh, root) {
  if (toGun.has(mesh)) return toGun.get(mesh);
  const m = new THREE.Matrix4(); for (let o = mesh; o; o = o === root ? null : o.parent) { o.updateMatrix(); m.premultiply(o.matrix); }
  m.premultiply(new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)); toGun.set(mesh, m); return m;
}
export function measure(root) { root.traverse(o => { if (paintable(o)) rest(o, root); }); }
const paintable = o => o.isMesh && !o.isSkinnedMesh && !o.userData.sleeve && o.material && !Array.isArray(o.material);
const VERT = '\nvPq=(uPm*vec4(position,1.)).xyz;vPn=normalize(mat3(uPm)*normal);', HEAD = 'uniform mat4 uPm;varying vec3 vPq,vPn;\n';
const FRAG = `varying vec3 vPq,vPn;uniform sampler2D uPt,uPd;uniform vec4 uKeep[4],uPar,uGlow;uniform vec3 uMotif;uniform float uRef;float pK;vec3 pC;
float pKeep(vec4 b){vec2 a=smoothstep(b.xz-.0015,b.xz+.0015,vPq.xy)*(1.-smoothstep(b.yw-.0015,b.yw+.0015,vPq.xy));return a.x*a.y;}
`;
const MAP = `#include <map_fragment>
{ pK=1.-max(max(pKeep(uKeep[0]),pKeep(uKeep[1])),max(pKeep(uKeep[2]),pKeep(uKeep[3])));
  vec3 n=normalize(vPn);float s=uPar.x;
  vec3 a=texture2D(uPt,vec2(-vPq.x+vPq.z,vPq.y)/s).rgb,b=texture2D(uPt,vec2(-vPq.x,vPq.z+vPq.y)/s).rgb;
  pC=mix(a,b,smoothstep(.55,.85,abs(n.y)));
  vec2 d=vec2(uMotif.x-vPq.x,vPq.y-uMotif.y)/vec2(uMotif.z,uMotif.z*.695)+.5;
  vec4 m=texture2D(uPd,clamp(d,0.,1.));float inb=step(0.,d.x)*step(d.x,1.)*step(0.,d.y)*step(d.y,1.);
  pC=mix(pC,m.rgb,m.a*inb*smoothstep(.35,.7,abs(n.z)));
  float l=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));float k=clamp(pow(max(l,1e-4)/uRef,.42),.42,1.28);
  pC*=mix(.72,.72*k,.85);
  diffuseColor.rgb=mix(diffuseColor.rgb,pC,pK); }`;
const ROUGH = '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,clamp(uPar.y+(roughnessFactor-.5)*.25,.06,1.),pK);';
const METAL = '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,uPar.z,pK);';
const EMIS = `#include <emissivemap_fragment>
{ float mx=max(pC.r,max(pC.g,pC.b));totalEmissiveRadiance+=pC*smoothstep(uGlow.x,uGlow.y,mx)*uGlow.z*pK;
  float f=1.-abs(dot(normalize(vViewPosition),normal));vec3 h=.5+.5*cos(6.28318*(f*1.4+vPq.x*3.+vec3(0.,.33,.67)));
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*(.55+h*.9),uPar.w*pK); }`;
function material(orig, mesh, key, P) {
  const mt = orig.clone(), B = BODY[key], keep = [0, 1, 2, 3].map(i => new THREE.Vector4(...(B.keep[i] || [9, 9, 9, 9]))), p = P.S.paint;
  const U = { uPm: { value: toGun.get(mesh) }, uPt: { value: P.map }, uPd: { value: P.motif }, uKeep: { value: keep }, uMotif: { value: new THREE.Vector3(...B.motif) },
    uPar: { value: new THREE.Vector4(p.size * (B.fit || 1), p.rough, p.metal, p.iri || 0) }, uGlow: { value: new THREE.Vector4(...(p.glow || [1, 2, 0]), 0) }, uRef: { value: avg(orig.map) } };
  mt.color = new THREE.Color(1, 1, 1);
  mt.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT);
    s.fragmentShader = FRAG + s.fragmentShader.replace('#include <map_fragment>', MAP).replace('#include <roughnessmap_fragment>', ROUGH).replace('#include <metalnessmap_fragment>', METAL).replace('#include <emissivemap_fragment>', EMIS); };
  mt.customProgramCacheKey = () => 'nh-pintura'; return mt;
}
// P = resultado de load(); null devolve o material de fábrica
export function apply(root, key, P) {
  root.traverse(o => {
    if (!paintable(o)) return; rest(o, root); const old = o.material; if (!o.userData.orig) o.userData.orig = o.material; const g = o.userData.orig;
    const ok = P && g.map && !g.transparent && !SKIP.test(g.name || ''); o.material = ok ? material(g, o, key, P) : g;
    if (old !== g && old !== o.material) old.dispose();
  });
}
