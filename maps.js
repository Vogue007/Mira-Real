// Mapas da Arena 3D do Neewhonor.
// Cada mapa tem: blocos (caixas de colisão e de tiro), pontos de nascimento, rotas dos bonecos de treino
// e uma função que monta a cena 3D (visual). O chão é plano; a colisão usa só as caixas.
// Bloco: [x, z, largura em x, profundidade em z, altura, tipo, material/cor, altura da base]
// Tipo 'invis' só bloqueia o andar (não aparece e não para tiros).
import * as THREE from 'three';
import { mergeGeometries } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js';

const mirror = list => list.concat(list.map(b => { const c = b.slice(); c[0] = -b[0]; c[1] = -b[1]; return c; }));
const mirrorPts = list => list.map(([x, z]) => [-x, -z]);
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- ajudas de construção ----------
export function boxGeo(w, h, d, tile, tileV) { // caixa com UV em metros (a textura repete pelo tamanho real)
  const geo = new THREE.BoxGeometry(w, h, d); if (!tile) return geo; const tv = tileV || tile;
  const uv = geo.attributes.uv, S = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * S[f][0] / tile, uv.getY(k) * S[f][1] / tv); }
  return geo;
}
function planeGeo(w, h, tile) { const g = new THREE.PlaneGeometry(w, h); if (tile) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile); } return g; }
// junta muitas peças com o mesmo material numa malha só (muito mais leve para o celular)
function batcher() {
  const groups = new Map(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
  return {
    add(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0, opt) {
      const g = geo.index ? geo : geo; _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(new THREE.Vector3(x, y, z), _q, _s); g.applyMatrix4(_m);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      let L = groups.get(mat); if (!L) groups.set(mat, L = { geos: [], cast: true, receive: true }); L.geos.push(g.index ? g.toNonIndexed() : g);
      if (opt && opt.cast === false) L.cast = false;
    },
    flush(scene) { for (const [mat, L] of groups) { const m = new THREE.Mesh(mergeGeometries(L.geos, false), mat); m.castShadow = L.cast; m.receiveShadow = true; scene.add(m); L.geos.forEach(g => g.dispose()); } groups.clear(); },
  };
}
function sky(scene, top, horizon, ground, sunDir) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: new THREE.Vector3(...sunDir).normalize() }, top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(horizon) }, gr: { value: new THREE.Color(ground) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 sunDir, top, hor, gr; void main(){ float h = max(vP.y, 0.);
      vec3 c = mix(hor, top, pow(h, .55)); c = mix(c, gr, 1. - smoothstep(-.08, 0., vP.y));
      float s = max(dot(vP, sunDir), 0.); c += vec3(1.,.9,.7) * (pow(s, 600.) * 3. + pow(s, 12.) * .25);
      // nuvens simples
      vec2 q = vP.xz / max(.12, vP.y) * 1.2; float n = sin(q.x*1.7+sin(q.y*1.3))*sin(q.y*1.1+sin(q.x*.7)); n = n*.7 + .3*sin(q.x*3.2+q.y*2.7); c = mix(c, vec3(1.,.96,.89), smoothstep(.48,.84,n) * .42 * smoothstep(.02,.25,vP.y));
      gl_FragColor = vec4(c, 1.); }` }));
  m.renderOrder = -1; m.frustumCulled = false; scene.add(m);
}
function sunLight(scene, color, intensity, pos, half) {
  const s = new THREE.DirectionalLight(color, intensity); s.position.set(...pos); s.castShadow = true; s.shadow.mapSize.set(2048, 2048);
  const c = s.shadow.camera; c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 1; c.far = 160; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.03;
  scene.add(s); scene.add(s.target); return s;
}
function ground(scene, map, w, d, tile, color = 0xffffff, rough = .95) {
  const g = new THREE.Mesh(planeGeo(w, d, tile), new THREE.MeshStandardMaterial({ map, color, roughness: rough, envMapIntensity: .3 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g); return g;
}
function canvasTex(n, draw, w) { const c = document.createElement('canvas'); c.width = w || n; c.height = n; const g = c.getContext('2d'); draw(g, w || n, n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
const loader = new THREE.TextureLoader();
function img(name, rep = true) { const t = loader.load(new URL('./assets/maps/' + name + '.webp', import.meta.url).href); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: .85, envMapIntensity: .35 }, o));
const SURFACE_LOOK={
  patio:{seed:71,base:'54,47,38',fine:'236,222,193',kind:'concrete',bump:.035},
  morro:{seed:77,base:'71,52,32',fine:'233,207,166',kind:'street',bump:.025},
  galpao:{seed:83,base:'31,35,39',fine:'176,169,149',kind:'industrial',bump:.022}
};
function surfaceWear(scene,key,w,d){
  const cfg=SURFACE_LOOK[key],R=rng(cfg.seed);
  const t=canvasTex(512,(g,n,h)=>{
    g.clearRect(0,0,n,h);
    // Faded ground stains and worn surface variation, baked once per map.
    for(let k=0;k<65;k++){
      const px=R()*n,py=R()*h,rx=8+R()*38,ry=5+R()*22;
      g.save();g.translate(px,py);g.rotate(R()*Math.PI);g.scale(rx,ry);
      const grad=g.createRadialGradient(0,0,0,0,0,1);
      grad.addColorStop(0,'rgba('+cfg.base+','+(.06+R()*.12)+')');grad.addColorStop(1,'rgba('+cfg.base+',0)');
      g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
    }
    for(let k=0;k<950;k++){
      g.fillStyle='rgba('+(k%3?cfg.base:cfg.fine)+','+(.03+R()*.13)+')';
      g.fillRect(R()*n,R()*h,.5+R()*2,.5+R()*2);
    }
    if(cfg.kind==='industrial'){
      for(let k=0;k<20;k++){const px=R()*n,py=R()*h;g.save();g.translate(px,py);g.rotate(R()*Math.PI);
        g.fillStyle='rgba(25,27,29,.10)';g.fillRect(-12,-1,24,2);g.fillRect(-12,4,24,2);g.restore();}
    }else{
      for(let k=0;k<30;k++){let px=R()*n,py=R()*h;g.strokeStyle='rgba('+cfg.base+',.16)';g.lineWidth=.65;g.beginPath();g.moveTo(px,py);
        for(let j=0;j<4;j++){px+=(R()-.5)*8;py+=(R()-.5)*8;g.lineTo(px,py)}g.stroke();}
    }
  });
  const mat=new THREE.MeshBasicMaterial({map:t,transparent:true,opacity:.8,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat);mesh.rotation.x=-Math.PI/2;mesh.position.y=.006;mesh.renderOrder=1;scene.add(mesh);
}
function surfaceRelief(mat,scale){if(mat.map){mat.bumpMap=mat.map;mat.bumpScale=scale;}return mat;}
function outsidePatio(scene){
  // Distant vegetation and industrial outlines beyond existing boundary walls.
  const R=rng(54),B=batcher(),trunk=std({color:0x685846}),leaves=[std({color:0x486144,flatShading:true}),std({color:0x658358,flatShading:true})],wall=std({color:0x83827c}),roof=std({color:0x494e51});
  for(const z of [-29,29])for(let x=-42;x<=42;x+=10){
    const h=3+R()*2;B.add(trunk,new THREE.CylinderGeometry(.13,.21,h,6),x,h/2,z,0,0,0,{cast:false});
    for(let n=0;n<3;n++)B.add(leaves[n%2],new THREE.IcosahedronGeometry(1.6+R()*.7,1),x+(R()-.5)*2,h+.7+R(),z+(R()-.5)*1.5,0,0,0,{cast:false});
  }
  for(const side of [-1,1])for(let j=0;j<3;j++){const h=5+R()*3,z=-24+j*24;
    B.add(wall,boxGeo(8,h,14,0),side*42,h/2,z,0,0,0,{cast:false});
    B.add(roof,boxGeo(8.4,.28,14.4,0),side*42,h+.1,z,0,0,0,{cast:false});}
  B.flush(scene);
}

// =====================================================================
// PÁTIO 7: pátio de contêineres com um galpão no meio
// =====================================================================
const PATIO_M = [
  [-6, -2.9, .3, 3.2, 4.2, 'wall'], [-6, 2.9, .3, 3.2, 4.2, 'wall'], [-6, 0, .3, 2.6, 1.6, 'wall', 0, 2.6],
  [-5.15, -4.5, 1.7, .3, 4.2, 'wall'], [2.15, -4.5, 7.7, .3, 4.2, 'wall'], [-3, -4.5, 2.6, .3, 1.6, 'wall', 0, 2.6],
  [-2.2, 1.6, 1.2, 1.2, 1.2, 'crate'], [-3.4, 1.6, 1.2, 1.2, 1.2, 'crate'], [-2.8, 1.6, 1.2, 1.2, 1.2, 'crate', 0, 1.2],
  [-16, -12, 6.1, 2.44, 2.6, 'cont', 0xb5462f], [-18, -6, 2.44, 6.1, 2.6, 'cont', 0x2f6db5], [-12, 8, 6.1, 2.44, 2.6, 'cont', 0x3b8a4a],
  [-12, 8, 6.1, 2.44, 2.6, 'cont', 0xc9a227, 2.6], [-22, 12, 2.44, 6.1, 2.6, 'cont', 0x7a7f86], [-8, -14, 6.1, 2.44, 2.6, 'cont', 0x8e3b2d],
  [-24, -3.5, .6, 3, 1.05, 'barrier'], [-24, 3.5, .6, 3, 1.05, 'barrier'], [-10, 0, .6, 3, 1.05, 'barrier'], [-14, 16, 3, .6, 1.05, 'barrier'],
  [-3, -9, 3, .6, 1.05, 'barrier'],
  [-15, 1, .4, 5, 2.2, 'wall'], [-20, -16, 1.2, 1.2, 1.2, 'crate'], [-18.8, -16, 1.2, 1.2, 1.2, 'crate'], [-20, -16, 1.2, 1.2, 1.2, 'crate', 0, 1.2],
  [-6, 12, 1.2, 1.2, 2.4, 'crate'], [-26, -12, 1.2, 1.2, 1.2, 'crate'], [-26, 9, 1.2, 1.2, 1.2, 'crate'],
];
const patio = {
  name: 'Pátio 7',
  blocks: [[0, -20.25, 61, .5, 4, 'wall'], [0, 20.25, 61, .5, 4, 'wall'], [-30.25, 0, .5, 41, 4, 'wall'], [30.25, 0, .5, 41, 4, 'wall'], [0, 0, 12.6, 9.6, .3, 'roof', 0, 4.2], ...mirror(PATIO_M)],
  spawnA: [[-27, 0], [-27, -2], [-27, 2], [-27, -5.5], [-27, 5.5]],
  spawnF: [[-27, 0], [27, 0], [0, -17], [0, 17], [-27, -17], [27, 17], [-27, 17], [27, -17], [-12, -2.5], [12, 2.5]],
  patrol: [[[-14, -3], [-14, 5]], [[-4, -7], [4, -7]], [[14, -6], [14, 4]], [[-4, 14], [4, 16]], [[22, -7.5], [22, 2]]],
  build(H, boxes) {
    const { TEX } = H, scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xd7d5c9, 48, 155);
    sky(scene,0x6799c1,0xe9d5b3,0x827b6b,[-.6,.65,.38]);
    scene.add(new THREE.HemisphereLight(0xe7eeff,0x685748,1.08));
    const sun=sunLight(scene,0xffddb4,2.25,[-34,33,22],38);
    surfaceRelief(ground(scene,TEX.ground,64,44,6,0xe5e0d7,.91).material,.035);
    surfaceWear(scene,'patio',64,44);outsidePatio(scene);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), std({ color: 0x6f6a5e, roughness: 1 })); out.rotation.x = -Math.PI / 2; out.position.y = -.02; scene.add(out);
    const lineM = new THREE.MeshBasicMaterial({ map: TEX.line, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const [x, z, w, d] of [[-20, 0, .15, 30], [20, 0, .15, 30], [0, -10.5, 40, .15], [0, 10.5, 40, .15]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineM); m.rotation.x = -Math.PI / 2; m.position.set(x, .01, z); scene.add(m); }
    const M = { wall: std({ map: TEX.concrete, roughness: .9 }), crate: std({ map: TEX.crate }), barrier: std({ map: TEX.barrier, roughness: .9 }), roof: std({ map: TEX.roof, roughness: .7, metalness: .3 }) };
    surfaceRelief(M.wall,.035);surfaceRelief(M.crate,.018);surfaceRelief(M.barrier,.025);
    const contM = {}, B = batcher();
    for (const b of boxes) {
      let mat, geo;
      if (b.kind === 'cont') { mat = contM[b.color] || (contM[b.color] = std({ map: TEX.cont, color: b.color, roughness: .6, metalness: .35, envMapIntensity: .5 })); geo = boxGeo(b.w, b.h, b.d, 0); }
      else if (b.kind === 'wall') { mat = M.wall; geo = boxGeo(b.w, b.h, b.d, 3); }
      else if (b.kind === 'roof') { mat = M.roof; geo = boxGeo(b.w, b.h, b.d, 4); }
      else if (b.kind === 'barrier') { mat = M.barrier; geo = boxGeo(b.w, b.h, b.d, 0); }
      else { mat = M.crate; geo = boxGeo(b.w, b.h, b.d, 0); }
      B.add(mat, geo, b.x, b.y0 + b.h / 2, b.z);
    }
    B.flush(scene);
    const inner = new THREE.PointLight(0xffe2b0, 14, 14, 1.6); inner.position.set(0, 3.6, 0); scene.add(inner);
    return { scene, sun };
  },
};

// =====================================================================
// MORRO DO SOL: vielas de uma favela carioca, casas de tijolo e reboco, fios, lajes e caixas d'água
// =====================================================================
const MORRO_M = (() => {
  const L = [];
  const mats = ['brick', 'teal', 'yellow', 'brick', 'pink', 'white', 'brick', 'blue', 'yellow'], hs = [6, 8.8, 3.2, 6, 8.8, 6, 3.2, 8.8, 6];
  // casas da borda norte (a sul é o espelho) e da borda oeste (a leste é o espelho)
  let x = -30, i = 0; for (const w of [6, 5, 7, 6, 8, 5, 7, 6, 10]) { L.push([x + w / 2, -18.25, w, 3.5, hs[i % 9], 'house', mats[i % 9]]); x += w; i++; }
  let z = -16.5; i = 3; for (const d of [6, 5, 5.5, 5, 6, 5.5, 0]) { if (!d) break; L.push([-28, z + d / 2, 4, d, hs[(i + 2) % 9], 'house', mats[(i + 4) % 9]]); z += d; i++; }
  L.push([-28, z + (16.5 - z) / 2, 4, 16.5 - z, 6, 'house', 'teal']);
  // quarteirões de dentro
  L.push(
    [-18, -11, 6, 6, 6, 'house', 'brick'], [-18.5, -2, 5, 6, 3.2, 'house', 'yellow'], [-18, 7, 6, 6, 8.8, 'house', 'teal'],
    [-9, -12.5, 6, 5, 6, 'house', 'pink'], [-9.5, -4, 5, 4, 3.2, 'house', 'brick'], [-9, 6, 6, 6, 6, 'house', 'yellow'],
    [0, 9.5, 6, 5, 6, 'house', 'brick'], [-18, 14.75, 8, 3.5, 3.2, 'house', 'white'], [-9, 14.25, 6, 4.5, 3.2, 'house', 'brick'],
    // praça: mureta, poste, bar com cadeiras, moto, engradados
    [-2.5, -1, .4, 2.5, 1.0, 'mureta'], [-4.6, -4.6, .3, .3, 7.5, 'pole'], [-14.4, 1.5, .7, 1.9, 1.05, 'moto'],
    [-15.1, -3.2, .55, .55, .9, 'chair'], [-15.1, -1.9, .7, .7, .75, 'table'], [-22.6, -6.4, .9, .5, 1.1, 'beer'],
    [-13.5, -15.8, .3, .3, 7.5, 'pole'], [-22.6, 9.5, .3, .3, 7.5, 'pole'], [-6.2, 1.6, 1.4, 1.4, 1.0, 'tank'],
  );
  return L;
})();
const morro = {
  name: 'Morro do Sol',
  blocks: [...mirror(MORRO_M), [0, -21, 70, 1, 5, 'invis'], [0, 21, 70, 1, 5, 'invis'], [-31, 0, 1, 44, 5, 'invis'], [31, 0, 1, 44, 5, 'invis']],
  spawnA: [[-23.5, 2.5], [-23.5, 0], [-23.5, -2.5], [-23.5, 5], [-23.5, -5]],
  spawnF: [[-23.5, 0], [23.5, 0], [0, -14.5], [0, 14.5], [-23.5, -14.5], [23.5, 14.5], [-23.5, 14.5], [23.5, -14.5], [-13.5, -8], [13.5, 8]],
  patrol: [[[-13.5, -6], [-13.5, 6]], [[0, -4], [0, 4]], [[-20, -7], [-8, -7]], [[13.5, -6], [13.5, 6]], [[8, 7], [20, 7]]],
  build(H, boxes) {
    const R = rng(7), scene = new THREE.Scene(); scene.fog=new THREE.Fog(0xc9dfdf,64,270);
    sky(scene,0x4c9bd4,0xe1e8d7,0x687d54,[.45,.75,-.4]);
    scene.add(new THREE.HemisphereLight(0xeaf5ff,0x78674c,1.16));
    const sun=sunLight(scene,0xffeace,2.55,[24,34,-20],36);
    const T = { teal: img('m_teal'), brick: img('m_brick'), yellow: img('m_yellow'), plaster: img('m_plaster'), ground: img('m_ground'), roof: img('m_roof') };
    surfaceRelief(ground(scene,T.ground,70,46,4,0xf5ebdb,.94).material,.025);surfaceWear(scene,'morro',70,46);
    const M = {
      brick: std({ map: T.brick }), teal: std({ map: T.teal }), yellow: std({ map: T.yellow }),
      pink: std({ map: T.plaster, color: 0xf0a8a0 }), white: std({ map: T.plaster, color: 0xf2ece0 }), blue: std({ map: T.plaster, color: 0x9cc0e4 }),
      slab: std({ map: T.plaster, color: 0xa9a59c }), roof: std({ map: T.roof, roughness: .6, metalness: .4, side: THREE.DoubleSide }),
      tankB: std({ color: 0x2c4f9e, roughness: .5 }), dark: std({ color: 0x222222, roughness: .6 }), red: std({ color: 0xc8231d, roughness: .5 }), yel: std({ color: 0xe5c21c, roughness: .5 }),
      pole: std({ map: T.plaster, color: 0x9a968c }), green: std({ color: 0x3f7d34, roughness: .9, flatShading: true }), leaf: std({ color: 0x2f6a2a, roughness: .9, flatShading: true }), trunk: std({ color: 0x6b4a2f }),
      metal: std({ color: 0x8a8f96, metalness: .6, roughness: .4 }),
    };
    for(const k of ['brick','teal','yellow','pink','white','blue','slab'])surfaceRelief(M[k],k==='brick'?.03:.016);
    // janelas com grade, portas de aço e portas de madeira (desenhadas no código)
    const winT = canvasTex(128, (g, w, h) => { g.fillStyle = '#d9d2c4'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2622'; g.fillRect(10, 10, w - 20, h - 26);
      g.fillStyle = '#4b3a2a'; for (let y = 14; y < h - 20; y += 9) g.fillRect(14, y, w - 28, 5);
      g.fillStyle = '#e8e4dc'; for (let x = 18; x < w - 12; x += 14) g.fillRect(x, 10, 3, h - 26); g.fillRect(10, h / 2 - 8, w - 20, 3);
      g.fillStyle = '#9a958c'; g.fillRect(4, h - 18, w - 8, 10); });
    const shutT = canvasTex(128, (g, w, h) => { g.fillStyle = '#8d8f90'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 6) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, w, 2); }
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(120,60,20,${Math.random() * .3})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 2); } g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h); });
    const doorT = canvasTex(128, (g, w, h) => { g.fillStyle = '#6a4325'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3e2714'; g.lineWidth = 3; for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.fillStyle = '#c9a24a'; g.fillRect(w - 26, h / 2, 8, 8); }, 64);
    const barT = canvasTex(256, (g, w, h) => { g.fillStyle = '#1d1712'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(w / 2, 20, 8, 0, 7); g.fill();
      g.fillStyle = '#3b2a1a'; g.fillRect(10, 70, w - 20, 6); g.fillRect(10, 120, w - 20, 6); for (let i = 0; i < 26; i++) { g.fillStyle = ['#5a3a14', '#2d5a24', '#a87a2a'][i % 3]; g.fillRect(16 + i * 9, 44 + (i % 2) * 2, 6, 26); g.fillRect(18 + i * 9, 96, 5, 24); }
      g.fillStyle = '#cfc6b6'; g.fillRect(0, h - 80, w, 80); g.fillStyle = '#b1a894'; for (let x = 0; x < w; x += 32) g.fillRect(x, h - 80, 2, 80); g.fillStyle = '#9fd3e0'; g.fillRect(w - 70, 40, 56, 130); });
    const Mw = { win: std({ map: winT, roughness: .7 }), shut: std({ map: shutT, metalness: .3, roughness: .6 }), door: std({ map: doorT }), bar: new THREE.MeshBasicMaterial({ map: barT }) };
    const B = batcher();
    const FLOOR = 2.9;
    for (const b of boxes) {
      if (b.kind === 'invis') continue;
      const cx = b.x, cz = b.z, y0 = b.y0;
      if (b.kind === 'house') {
        const mat = b.color; const plaster = mat !== 'brick';
        // térreo rebocado e andares de cima às vezes no tijolo à vista (obra sem acabamento)
        const lower = plaster && b.h > 4 && R() < .55 ? FLOOR : b.h;
        B.add(M[mat], boxGeo(b.w, lower, b.d, mat === 'brick' ? 1.4 : 2.1), cx, y0 + lower / 2, cz);
        if (lower < b.h) B.add(M.brick, boxGeo(b.w, b.h - lower, b.d, 1.4), cx, y0 + lower + (b.h - lower) / 2, cz);
        // laje por cima, com borda
        B.add(M.slab, boxGeo(b.w + .3, .22, b.d + .3, 3), cx, b.h + .11, cz);
        // caixa d'água azul, ferros de laje, telhado de zinco nas casas baixas
        if (b.h > 3.5 && R() < .7) { const tx = cx + (R() - .5) * (b.w - 1.6), tz = cz + (R() - .5) * (b.d - 1.6); B.add(M.tankB, new THREE.CylinderGeometry(.62, .55, .95, 14), tx, b.h + .7, tz); B.add(M.tankB, new THREE.CylinderGeometry(.64, .64, .08, 14), tx, b.h + 1.2, tz); }
        if (R() < .6) for (const [sx, sz] of [[-1, -1], [1, 1], [1, -1]]) if (R() < .6) B.add(M.metal, new THREE.CylinderGeometry(.015, .015, .9, 4), cx + sx * (b.w / 2 - .15), b.h + .55, cz + sz * (b.d / 2 - .15));
        if (b.h <= 3.5 && R() < .7) B.add(M.roof, planeGeo(b.w + .6, b.d + .6, 2.2), cx, b.h + .55, cz, -Math.PI / 2 + .12, 0, 0, { cast: true });
        // janelas e portas nas 4 fachadas
        const faces = [[0, 0, -1, b.w], [0, 0, 1, b.w], [-1, 0, 0, b.d], [1, 0, 0, b.d]];
        for (const [nx, , nz, len] of faces) {
          const fx = cx + nx * (b.w / 2 + .02), fz = cz + nz * (b.d / 2 + .02), ry = Math.atan2(nx, nz);
          const n = Math.max(1, Math.floor(len / 2.6)), floors = Math.round(b.h / FLOOR);
          for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) {
            if (R() < .35) continue; const u = (k + .5) / n - .5, px = fx + (nz !== 0 ? u * len : 0) * 1, pz = fz + (nx !== 0 ? u * len : 0);
            const along = nz !== 0 ? [px, fz] : [fx, pz];
            if (f === 0 && R() < .35) { const sh = R() < .5; B.add(sh ? Mw.shut : Mw.door, new THREE.PlaneGeometry(sh ? 2 : 1, 2.1), along[0], 1.05, along[1], 0, ry, 0, { cast: false }); }
            else B.add(Mw.win, new THREE.PlaneGeometry(1.1, 1.1), along[0], f * FLOOR + 1.55, along[1], 0, ry, 0, { cast: false });
          }
        }
      } else if (b.kind === 'mureta') { B.add(M.teal, boxGeo(b.w, b.h, b.d, 2), cx, y0 + b.h / 2, cz); B.add(M.slab, boxGeo(b.w + .1, .08, b.d + .1, 2), cx, b.h + .04, cz); }
      else if (b.kind === 'pole') { B.add(M.pole, new THREE.CylinderGeometry(.11, .16, b.h, 8), cx, b.h / 2, cz); B.add(M.dark, new THREE.BoxGeometry(.5, .7, .45), cx + .3, b.h - 1.4, cz); B.add(M.pole, new THREE.BoxGeometry(1.6, .12, .12), cx, b.h - .4, cz); }
      else if (b.kind === 'moto') { // moto parada
        const r = .3; for (const s of [-1, 1]) B.add(M.dark, new THREE.TorusGeometry(r, .09, 8, 18), cx, r + .05, cz + s * .65, 0, Math.PI / 2, 0);
        B.add(M.dark, new THREE.BoxGeometry(.3, .35, 1.1), cx, .7, cz); B.add(M.dark, new THREE.BoxGeometry(.28, .12, .6), cx, .92, cz + .25); B.add(M.metal, new THREE.BoxGeometry(.7, .05, .05), cx, 1.05, cz - .55);
        B.add(M.metal, new THREE.CylinderGeometry(.13, .13, .2, 10), cx, .95, cz - .62, Math.PI / 2, 0, 0); }
      else if (b.kind === 'chair') { B.add(M.red, new THREE.BoxGeometry(.48, .06, .46), cx, .45, cz); B.add(M.red, new THREE.BoxGeometry(.48, .5, .05), cx + .22, .72, cz, 0, Math.PI / 2, 0); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(M.red, new THREE.CylinderGeometry(.025, .025, .45, 5), cx + a * .2, .22, cz + c * .2);
        B.add(M.red, new THREE.BoxGeometry(.48, .06, .46), cx, .45, cz + 2.6); B.add(M.red, new THREE.BoxGeometry(.48, .5, .05), cx + .22, .72, cz + 2.6, 0, Math.PI / 2, 0); }
      else if (b.kind === 'table') { B.add(M.red, new THREE.BoxGeometry(.7, .05, .7), cx, .72, cz); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(M.red, new THREE.CylinderGeometry(.025, .025, .72, 5), cx + a * .3, .36, cz + c * .3); }
      else if (b.kind === 'beer') { for (let k = 0; k < 3; k++) B.add(k % 2 ? M.yel : M.red, new THREE.BoxGeometry(.45, .3, .35), cx + (k === 2 ? 0 : (k - .5) * .45), .15 + (k === 2 ? .3 : 0), cz); }
      else if (b.kind === 'tank') { B.add(M.tankB, new THREE.CylinderGeometry(.7, .62, 1.0, 14), cx, .5, cz); }
      else B.add(M.slab, boxGeo(b.w, b.h, b.d, 2), cx, y0 + b.h / 2, cz);
    }
    // bar na fachada leste da casa amarela da praça
    B.add(Mw.bar, new THREE.PlaneGeometry(3.4, 2.4), -15.98, 1.2, -2, 0, Math.PI / 2, 0, { cast: false });
    // árvores e plantas
    for (const [x, z, s] of [[-24.5, -12, 1.2], [24.5, 12, 1.2], [-4.5, 13, 1], [4.5, -13, 1], [-14, 11.5, .8], [14, -11.5, .8]]) {
      B.add(M.trunk, new THREE.CylinderGeometry(.12 * s, .18 * s, 3 * s, 6), x, 1.5 * s, z);
      for (let k = 0; k < 4; k++) B.add(k % 2 ? M.green : M.leaf, new THREE.IcosahedronGeometry((1 + R() * .6) * s, 1), x + (R() - .5) * 1.6 * s, (3.2 + R()) * s, z + (R() - .5) * 1.6 * s);
    }
    for (const [x, z] of [[-21.5, 4], [-6.6, -9], [6.6, 9], [21.5, -4], [-12.6, 10]]) { B.add(M.pink, new THREE.CylinderGeometry(.22, .16, .35, 8), x, .17, z); B.add(M.leaf, new THREE.IcosahedronGeometry(.38, 1), x, .6, z); }
    B.flush(scene);
    // fios de luz cruzando as vielas (barrigas de fio)
    const pts = [], tops = boxes.filter(b => b.kind === 'house' || b.kind === 'pole').map(b => [b.x + (R() - .5) * b.w * .8, b.kind === 'pole' ? b.h - .4 : b.h - .2 + R() * .4, b.z + (R() - .5) * b.d * .8]);
    for (let k = 0; k < 90; k++) { const a = tops[Math.floor(R() * tops.length)], c = tops[Math.floor(R() * tops.length)]; const d = Math.hypot(a[0] - c[0], a[2] - c[2]); if (d < 4 || d > 13) continue;
      const sag = .4 + d * .06; let p = a; for (let s = 1; s <= 10; s++) { const t = s / 10, q = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (c[2] - a[2]) * t]; pts.push(...p, ...q); p = q; } }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x151515 })));
    // varais com roupas nas lajes
    const clothC = [0xd94a3d, 0x3b6fd1, 0xf2f2f2, 0xf2c230, 0x4aa35a, 0xd96aa7];
    const clothM = clothC.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .9, side: THREE.DoubleSide }));
    const CB = batcher(), cl = [];
    for (const b of boxes.filter(b => b.kind === 'house' && b.h > 3.5)) { if (R() < .45) continue; const y = b.h + 1.3, x0 = b.x - b.w / 2 + .3, x1 = b.x + b.w / 2 - .3, z = b.z + (R() - .5) * (b.d - 1);
      cl.push(x0, y, z, x1, y, z); for (let x = x0 + .3; x < x1 - .3; x += .55 + R() * .3) if (R() < .75) CB.add(clothM[Math.floor(R() * clothM.length)], new THREE.PlaneGeometry(.45, .55 + R() * .3), x, y - .35, z, 0, 0, (R() - .5) * .1, { cast: true }); }
    CB.flush(scene); const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cl, 3)); scene.add(new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0x333333 })));
    // morro ao fundo cheio de casinhas, mar e o Pão de Açúcar
    const hill = new THREE.Mesh(new THREE.CylinderGeometry(120, 260, 70, 48, 1, true, Math.PI * .35, Math.PI * 1.55), std({ color: 0x5f7044, roughness: 1, side: THREE.DoubleSide })); hill.position.set(0, 6, 0); scene.add(hill);
    const hb = new THREE.BoxGeometry(1, 1, 1), hm = new THREE.InstancedMesh(hb, std({ map: T.plaster, roughness: .9 }), 900), col = new THREE.Color(), mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const pal = [0xc2552f, 0xb85a3a, 0xd8c48f, 0x7fb5a8, 0xe0a49b, 0xeeeeee, 0xc9a227, 0x9fbcd8, 0xa65334];
    let n = 0; for (let k = 0; k < 2400 && n < 900; k++) { const a = Math.PI * .35 + R() * Math.PI * 1.55 + Math.PI / 2, r = 36 + R() * 110; // de frente para o mar fica aberto
      const x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 33 && Math.abs(z) < 24) continue; const y = Math.max(0, (r - 34) * .42);
      const w = 3 + R() * 4, h = 3 + R() * 6, d = 3 + R() * 4; e.set(0, R() * .4 - .2 + Math.atan2(x, z), 0); q.setFromEuler(e); mtx.compose(new THREE.Vector3(x, y + h / 2 - 1, z), q, new THREE.Vector3(w, h, d)); hm.setMatrixAt(n, mtx); hm.setColorAt(n, col.setHex(pal[Math.floor(R() * pal.length)])); n++; }
    hm.count = n; scene.add(hm);
    const tm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), M.green, 260); n = 0;
    for (let k = 0; k < 600 && n < 260; k++) { const a = Math.PI * .35 + R() * Math.PI * 1.55 + Math.PI / 2, r = 38 + R() * 120, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 33 && Math.abs(z) < 24) continue;
      const s = 2 + R() * 4; mtx.compose(new THREE.Vector3(x, Math.max(0, (r - 34) * .42) + s * .6, z), q.identity(), new THREE.Vector3(s, s * .8, s)); tm.setMatrixAt(n++, mtx); } tm.count = n; scene.add(tm);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 500), std({ color: 0x2f78a8, roughness: .15, metalness: .2, envMapIntensity: .8 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -6, -260); scene.add(sea);
    const rock = std({ color: 0x55604d, roughness: .95 }), sug = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), rock); sug.scale.set(1, 2.6, 1); sug.position.set(70, 10, -300); scene.add(sug);
    const sug2 = new THREE.Mesh(new THREE.SphereGeometry(26, 20, 12), rock); sug2.scale.set(1.6, 1.1, 1); sug2.position.set(10, -8, -290); scene.add(sug2);
    const shore = new THREE.Mesh(new THREE.CylinderGeometry(60, 140, 30, 24), std({ color: 0x6d7a55, roughness: 1 })); shore.position.set(-120, -12, -240); scene.add(shore);
    return { scene, sun };
  },
};

// =====================================================================
// GALPÃO 07: galpão portuário de aço, com ponte rolante, tubos, máquinas e contêiner
// =====================================================================
const GALPAO_M = [
  [-30.25, -11.125, .5, 14.25, 12.5, 'wall'], [-30.25, 11.125, .5, 14.25, 12.5, 'wall'], [-30.25, 0, .5, 8, 5.5, 'wall', 0, 7], [-31, 0, .5, 8, 3, 'invis'],
  [-25, -9, .7, .7, 12.5, 'col'], [-15, -9, .7, .7, 12.5, 'col'], [-5, -9, .7, .7, 12.5, 'col'], [-25, 9, .7, .7, 12.5, 'col'], [-15, 9, .7, .7, 12.5, 'col'], [-5, 9, .7, .7, 12.5, 'col'],
  [-17, -3, 6, 2.2, 1.4, 'pipes'], [-8, 13, 2.2, 6, 1.4, 'pipes'],
  [-20, 6, 4, 3, 2.6, 'machine'], [-9, -13, 3.5, 3, 2.4, 'machine'],
  [-3, 5, 2.44, 6.1, 2.6, 'cont'],
  [-12, 2, 1.6, 1.6, 1.3, 'ycrate'], [-24, -12, 1.6, 1.6, 1.3, 'ycrate'], [-4, -6, 1.6, 1.6, 1.3, 'ycrate'],
  [-27, -14, 1.2, 1.0, 1.0, 'pallet'], [-27, 12, 1.2, 1.0, 1.25, 'pallet'],
  [-13, -8, 1.3, 2.6, 2.2, 'forklift'],
  [-18, 15.75, 8, 4.5, 3, 'office', 0, 3.6], [-21.6, 13.8, .3, .3, 3.6, 'col'], [-14.4, 13.8, .3, .3, 3.6, 'col'], [-24.4, 13, 1.2, 6, 3.6, 'stairs'],
];
const galpao = {
  name: 'Galpão 07',
  blocks: [[0, -18.25, 61, .5, 12.5, 'wall'], [0, 18.25, 61, .5, 12.5, 'wall'], [0, 0, 61, 37, .4, 'roof', 0, 12.5],
    [-.8, 0, .6, 36, 1.0, 'beam', 0, 9.6], [.8, 0, .6, 36, 1.0, 'beam', 0, 9.6], [0, 0, 2.8, 2.2, 1.1, 'trolley', 0, 10.6], ...mirror(GALPAO_M)],
  spawnA: [[-27, 0], [-27, -2.5], [-27, 2.5], [-27, -5], [-27, 5]],
  spawnF: [[-27, 0], [27, 0], [0, -15], [0, 15], [-25, -16], [25, 16], [-27.5, 16.5], [27.5, -16.5], [-10, -4], [10, 4]],
  patrol: [[[-10, -4], [-10, 6]], [[0, -3], [0, 3]], [[-22, -6.5], [-16.5, -6.5]], [[10, 4], [10, -6]], [[16, 6.5], [22, 6.5]]],
  build(H, boxes) {
    const R = rng(11), scene = new THREE.Scene(); scene.fog=new THREE.Fog(0xa6a7a3,30,130);
    sky(scene,0x819bb9,0xe9dac3,0x6a6a66,[-.6,.5,.2]);
    scene.add(new THREE.HemisphereLight(0xd7e3ed,0x5b5147,.98));
    const sun=sunLight(scene,0xffdfae,2.35,[-30,30,14],36); // entra pelas claraboias
    const T = { steel: img('g_steel'), yellow: img('g_yellow'), cont: img('g_cont'), floor: img('g_floor'), plate: img('g_plate'), pipes: img('g_pipes', false) };
    surfaceRelief(ground(scene,T.floor,61,37,5,0xcac8c2,.68).material,.022);surfaceWear(scene,'galpao',61,37);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), std({ color: 0x5d5a55, roughness: 1 })); out.rotation.x = -Math.PI / 2; out.position.y = -.03; scene.add(out);
    const corr = canvasTex(256, (g, w, h) => { g.fillStyle = '#7d8790'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { const r = g.createLinearGradient(x, 0, x + 16, 0); r.addColorStop(0, 'rgba(0,0,0,.3)'); r.addColorStop(.5, 'rgba(255,255,255,.15)'); r.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = r; g.fillRect(x, 0, 16, h); }
      for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(110,60,25,${Math.random() * .25})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 1 + Math.random() * 3); } });
    const winT = canvasTex(256, (g, w, h) => { g.fillStyle = '#fff6df'; g.fillRect(0, 0, w, h); const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(255,255,255,.0)'); r.addColorStop(1, 'rgba(255,214,150,.6)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
      g.fillStyle = '#39424c'; for (let x = 0; x <= w; x += 32) g.fillRect(x - 3, 0, 6, h); for (let y = 0; y <= h; y += 42) g.fillRect(0, y - 3, w, 6); for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(80,90,100,.5)'; g.fillRect(Math.floor(Math.random() * 8) * 32 + 3, Math.floor(Math.random() * 6) * 42 + 3, 26, 36); } });
    const M = {
      wall: std({ map: corr, metalness: .4, roughness: .6 }), steel: std({ map: T.steel, metalness: .5, roughness: .55 }), yellow: std({ map: T.yellow, metalness: .4, roughness: .5 }),
      cont: std({ map: T.cont, metalness: .35, roughness: .6 }), plate: std({ map: T.plate, metalness: .6, roughness: .4 }), pipe: std({ color: 0x6b5446, metalness: .65, roughness: .45 }),
      pipeEnd: std({ map: T.pipes, metalness: .5, roughness: .5 }), green: std({ map: T.steel, color: 0x9ec79a, metalness: .4, roughness: .6 }), dark: std({ color: 0x1e2024, roughness: .5, metalness: .4 }),
      wood: std({ map: H.TEX.crate, color: 0xc9a77b }), roof: std({ color: 0x3b4046, metalness: .5, roughness: .7 }), glass: new THREE.MeshStandardMaterial({ color: 0x9fc4d8, emissive: 0x6d8ea0, emissiveIntensity: .6, roughness: .1, metalness: .2 }),
      win: new THREE.MeshBasicMaterial({ map: winT, fog: false, toneMapped: false, color: 0xd8cbb0 }), sky: new THREE.MeshBasicMaterial({ color: 0xfff2d6, toneMapped: false }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffe4a8, toneMapped: false }), black: std({ color: 0x111111 }), puddle: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .04, metalness: .3, envMapIntensity: 1.2, transparent: true, opacity: .75, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }),
      line: new THREE.MeshStandardMaterial({ color: 0xe0b520, roughness: .6, polygonOffset: true, polygonOffsetFactor: -1 }),
    };
    for(const k of ['wall','steel','cont','plate','wood'])surfaceRelief(M[k],k==='wall'?.022:.012);
    const B = batcher();
    for (const b of boxes) {
      if (b.kind === 'invis') continue; const cx = b.x, cz = b.z, cy = b.y0 + b.h / 2;
      if (b.kind === 'wall') { B.add(M.wall, boxGeo(b.w, b.h, b.d, 3), cx, cy, cz); }
      else if (b.kind === 'roof') { const g = boxGeo(b.w, b.h, b.d, 6); B.add(M.roof, g, cx, cy, cz, 0, 0, 0, { cast: false }); }
      else if (b.kind === 'col') { B.add(M.steel, boxGeo(b.w, b.h, b.d, 1.2, 3), cx, cy, cz); B.add(M.steel, boxGeo(b.w + .3, .15, b.d + .3, 1), cx, .07, cz); }
      else if (b.kind === 'beam' || b.kind === 'trolley') { B.add(M.yellow, boxGeo(b.w, b.h, b.d, 3), cx, cy, cz); }
      else if (b.kind === 'pipes') { // feixe de tubos com cintas amarelas
        const along = b.w > b.d, L = along ? b.w : b.d, S = along ? b.d : b.w, r = .3, n = Math.floor(S / (2 * r)), rows = Math.round(b.h / (2 * r * .9));
        for (let row = 0; row < rows; row++) { const m = n - (row % 2); for (let k = 0; k < m; k++) { const off = -S / 2 + r + k * 2 * r + (row % 2) * r, y = r + row * r * 1.75;
          const g = new THREE.CylinderGeometry(r, r, L, 14, 1, false); B.add(M.pipe, g, along ? cx : cx + off, y + .12, along ? cz + off : cz, along ? 0 : Math.PI / 2, 0, along ? Math.PI / 2 : 0);
          for (const s of [-1, 1]) B.add(M.pipeEnd, new THREE.CircleGeometry(r * .98, 14), along ? cx + s * (L / 2 + .01) : cx + off, y + .12, along ? cz + off : cz + s * (L / 2 + .01), 0, along ? s * Math.PI / 2 : (s > 0 ? 0 : Math.PI), 0, { cast: false }); } }
        for (const s of [-.3, .3]) B.add(M.yellow, boxGeo(along ? .1 : S + .06, b.h + .05, along ? S + .06 : .1, 1), along ? cx + s * L : cx, b.h / 2 + .1, along ? cz : cz + s * L);
        B.add(M.wood, boxGeo(along ? L * .9 : S, .12, along ? S : L * .9, 1), cx, .06, cz); }
      else if (b.kind === 'machine') { B.add(M.green, boxGeo(b.w, b.h * .7, b.d, 1.5), cx, b.h * .35, cz); B.add(M.green, boxGeo(b.w * .6, b.h * .3, b.d * .7, 1.5), cx - b.w * .15, b.h * .85, cz);
        B.add(M.pipe, new THREE.CylinderGeometry(.42, .42, b.d + .4, 16), cx + b.w * .3, b.h * .78, cz, Math.PI / 2, 0, 0); B.add(M.dark, boxGeo(.6, .8, .1, 1), cx - b.w / 2 + .5, b.h * .5, cz - b.d / 2 - .05); B.add(M.yellow, boxGeo(b.w + .1, .12, .12, 1), cx, .3, cz - b.d / 2 - .02); }
      else if (b.kind === 'cont') { B.add(M.cont, boxGeo(b.w, b.h, b.d, 2.44, 2.6), cx, cy, cz); }
      else if (b.kind === 'ycrate') { B.add(M.yellow, boxGeo(b.w, b.h, b.d, 1.6), cx, cy, cz); B.add(M.dark, boxGeo(b.w + .04, .08, b.d + .04, 1), cx, b.h - .1, cz); }
      else if (b.kind === 'pallet') { for (let y = 0; y < b.h - .05; y += .16) B.add(M.wood, boxGeo(b.w, .12, b.d, 1.2), cx, y + .06, cz, 0, (R() - .5) * .08, 0); }
      else if (b.kind === 'forklift') { // empilhadeira amarela
        B.add(M.yellow, boxGeo(b.w, .9, b.d * .75, 1.2), cx, .75, cz + b.d * .1); B.add(M.dark, boxGeo(b.w * .9, .5, b.d * .3, 1), cx, 1.45, cz + b.d * .3);
        for (const s of [-1, 1]) { B.add(M.dark, boxGeo(.06, 1.2, .06, 1), cx + s * b.w * .42, 1.8, cz - b.d * .05); B.add(M.dark, boxGeo(.08, 2.2, .1, 1), cx + s * .3, 1.1, cz - b.d * .42); B.add(M.dark, boxGeo(.1, .05, .9, 1), cx + s * .25, .1, cz - b.d * .65); }
        B.add(M.dark, boxGeo(b.w * .9, .06, b.d * .55, 1), cx, 2.4, cz + .05);
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(M.black, new THREE.CylinderGeometry(.3, .3, .22, 14), cx + sx * (b.w / 2 - .02), .3, cz + sz * b.d * .3, 0, 0, Math.PI / 2); }
      else if (b.kind === 'office') { // escritório suspenso com janelas
        B.add(M.steel, boxGeo(b.w, .25, b.d, 2), cx, b.y0 + .12, cz); B.add(M.wall, boxGeo(b.w, b.h, .15, 3), cx, cy, cz + b.d / 2 - .07); for (const s of [-1, 1]) B.add(M.wall, boxGeo(.15, b.h, b.d, 3), cx + s * (b.w / 2 - .07), cy, cz);
        B.add(M.glass, new THREE.PlaneGeometry(b.w - .3, b.h * .55), cx, b.y0 + b.h * .6, cz - b.d / 2 + .02, 0, Math.PI, 0, { cast: false }); B.add(M.wall, boxGeo(b.w, b.h * .35, .12, 3), cx, b.y0 + b.h * .17, cz - b.d / 2 + .06);
        B.add(M.roof, boxGeo(b.w + .2, .15, b.d + .2, 3), cx, b.y0 + b.h + .07, cz); for (let x = -b.w / 2; x <= b.w / 2; x += 1) B.add(M.yellow, boxGeo(.05, 1, .05, 1), cx + x, b.y0 + b.h + .6, cz - b.d / 2); B.add(M.yellow, boxGeo(b.w, .06, .06, 1), cx, b.y0 + b.h + 1.1, cz - b.d / 2); }
      else if (b.kind === 'stairs') { const n = 12, L = b.d; for (let k = 0; k < n; k++) { const t = (k + .5) / n; B.add(M.plate, boxGeo(b.w, .06, L / n + .05, 1), cx, b.h * t, cz - L / 2 + L * t * (cz > 0 ? 1 : 1)); }
        for (const s of [-1, 1]) { const len = Math.hypot(L, b.h), ang = Math.atan2(b.h, L); B.add(M.yellow, boxGeo(.06, .06, len, 1), cx + s * b.w / 2, b.h / 2 + .9, cz, -ang, 0, 0); B.add(M.steel, boxGeo(.08, .3, len, 1), cx + s * b.w / 2, b.h / 2, cz, -ang, 0, 0); } }
      else B.add(M.steel, boxGeo(b.w, b.h, b.d, 2), cx, cy, cz);
    }
    // estrutura do telhado (treliças), claraboias, faixa de janelas, trilhos e lâmpadas
    for (let x = -30; x <= 30; x += 5) { B.add(M.steel, boxGeo(.3, .5, 36.5, 1, 1), x, 12.2, 0, 0, 0, 0, { cast: false }); for (const s of [-1, 1]) B.add(M.steel, boxGeo(.3, .6, .4, 1), x, 9.3, s * 17.8); }
    for (const s of [-1, 1]) B.add(M.yellow, boxGeo(60, .5, .5, 3), 0, 9.35, s * 17.6);
    for (const z of [-11, -4, 4, 11]) B.add(M.sky, new THREE.PlaneGeometry(58, 2.2), 0, 12.29, z, Math.PI / 2, 0, 0, { cast: false });
    for (const s of [-1, 1]) for (let x = -27.5; x < 30; x += 5) B.add(M.win, new THREE.PlaneGeometry(4.4, 3.4), x, 8, s * 17.98, 0, s > 0 ? Math.PI : 0, 0, { cast: false });
    for (const s of [-1, 1]) for (const z of [-15, -10, 10, 15]) B.add(M.win, new THREE.PlaneGeometry(4.4, 3.4), s * 29.98, 9, z, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0, { cast: false });
    const lamps = []; for (let x = -25; x <= 25; x += 10) for (const z of [-6, 6]) { B.add(M.dark, new THREE.ConeGeometry(.45, .4, 14, 1, true), x, 10.7, z, 0, 0, 0, { cast: false }); B.add(M.lamp, new THREE.CircleGeometry(.4, 14), x, 10.5, z, Math.PI / 2, 0, 0, { cast: false }); B.add(M.dark, boxGeo(.02, 1.6, .02, 1), x, 11.6, z); lamps.push([x, z]); }
    // ponte rolante: gancho pendurado
    B.add(M.dark, boxGeo(.04, 4.6, .04, 1), -.15, 8.3, 0); B.add(M.dark, boxGeo(.04, 4.6, .04, 1), .15, 8.3, 0); B.add(M.yellow, boxGeo(.7, .9, .4, 1), 0, 5.8, 0); B.add(M.dark, new THREE.TorusGeometry(.28, .07, 8, 16, Math.PI * 1.5), 0, 5.05, 0, 0, 0, Math.PI * .75);
    // faixas amarelas e poças no chão
    for (const [x, z, w, d] of [[0, -6.8, 50, .18], [0, 6.8, 50, .18], [-20.5, 0, .18, 13.6], [20.5, 0, .18, 13.6]]) B.add(M.line, new THREE.PlaneGeometry(w, d), x, .012, z, -Math.PI / 2, 0, 0, { cast: false });
    for (let k = 0; k < 12; k++) { const x = (R() - .5) * 52, z = (R() - .5) * 30; B.add(M.puddle, new THREE.CircleGeometry(.8 + R() * 1.6, 18), x, .015, z, -Math.PI / 2, 0, 0, { cast: false }); }
    B.flush(scene);
    for (const [x, z] of [[-20, 0], [0, -6], [0, 6], [20, 0]]) { const L = new THREE.PointLight(0xffd6a5, 36, 23, 1.5); L.position.set(x, 9.5, z); scene.add(L); }
    // fachos de luz entrando pelas janelas
    const rayT = canvasTex(128, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(255,236,200,.55)'); r.addColorStop(1, 'rgba(255,236,200,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-in'; const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(.5, 'rgba(0,0,0,1)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h); });
    const rayM = new THREE.MeshBasicMaterial({ map: rayT, transparent: true, opacity: .23, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (const x of [-22.5, -12.5, -2.5, 7.5, 17.5]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 13), rayM); m.position.set(x + 3, 4.6, -13.5); m.rotation.set(-.55, .5, .35); scene.add(m); }
    // porto lá fora, visto pelos portões
    const portM = std({ color: 0xb8402e, metalness: .4, roughness: .6 }), whiteM = std({ color: 0xdedede });
    for (const s of [-1, 1]) {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 600), std({ color: 0x3f6c86, roughness: .2, metalness: .2 })); sea.rotation.x = -Math.PI / 2; sea.position.set(s * 260, -2, 0); scene.add(sea);
      for (let k = 0; k < 3; k++) { const g = new THREE.Group(), x = s * (70 + k * 22), z = (k - 1) * 28;
        for (const [a, c] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.8, 26, .8), k % 2 ? whiteM : portM); leg.position.set(a, 13, c); g.add(leg); }
        const top = new THREE.Mesh(new THREE.BoxGeometry(46, 2, 2), k % 2 ? whiteM : portM); top.position.set(s * 12, 27, 0); g.add(top); g.position.set(x, 0, z); scene.add(g); }
      for (let k = 0; k < 10; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 2.4), std({ color: [0xb5462f, 0x2f6db5, 0x3b8a4a, 0xc9a227, 0x7a7f86][k % 5] })); c.position.set(s * (40 + (k % 5) * 7), 1.3 + Math.floor(k / 5) * 2.6, -8 + (k % 3) * 3); scene.add(c); }
    }
    return { scene, sun };
  },
};

export const MAPS = { patio, morro, galpao };
export const MAP_KEYS = Object.keys(MAPS);
