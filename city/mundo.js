// Chão, obstáculos, câmera e caminhos a pé. Lê city/assets/cidade.json, gerado junto com a geometria.
import { COSTA, RAIO } from './layout.js?v=1';
const rad = Math.PI / 180, CEL = 4;
export function criaMundo(info) {
  const S = info.solidos.map(o => o.c ? { c: o.c, y: o.y, r: o.c[2] } : { x: o.b[0], z: o.b[1], hx: o.b[2], hz: o.b[3], co: Math.cos(o.b[4] * rad), si: Math.sin(o.b[4] * rad), y: o.y, r: Math.hypot(o.b[2], o.b[3]) }), G = new Map(), E = (info.elipses || []).map(e => ({ ...e, co: Math.cos(e.c[2] * rad), si: Math.sin(e.c[2] * rad) })), P = info.pisos.map(p => ({ x: p[0], z: p[1], hx: p[2], hz: p[3], co: Math.cos(p[4] * rad), si: Math.sin(p[4] * rad), a: p[5], b: p[6] }));
  S.forEach(s => { const [x, z] = s.c || [s.x, s.z], r = s.r + 1; for (let i = Math.floor((x - r) / CEL); i <= Math.floor((x + r) / CEL); i++) for (let j = Math.floor((z - r) / CEL); j <= Math.floor((z + r) / CEL); j++) { const k = i * 1000 + j; (G.get(k) || G.set(k, []).get(k)).push(s); } });
  const perto = (x, z) => G.get(Math.floor(x / CEL) * 1000 + Math.floor(z / CEL)) || [], terra = (x, z) => { let d = false; for (let i = 0, j = COSTA.length - 1; i < COSTA.length; j = i++) { const [a, b] = COSTA[i], [c, e] = COSTA[j]; if ((b > z) !== (e > z) && x < (c - a) * (z - b) / (e - b) + a) d = !d; } return d; };
  // altura do chão mais alto que dá para alcançar com um passo a partir de y; null = água
  function chao(x, z, y = 0) {
    let h = terra(x, z) ? 0 : null; const lim = y + .5;
    for (const p of P) { const a = x - p.x, b = z - p.z, u = a * p.co - b * p.si, v = a * p.si + b * p.co; if (Math.abs(u) > p.hx || Math.abs(v) > p.hz) continue; const t = p.a + (p.b - p.a) * (v + p.hz) / (2 * p.hz); if (t <= lim && (h === null || t > h)) h = t; }
    for (const e of E) { const a = x - e.c[0], b = z - e.c[1], u = a * e.co - b * e.si, v = a * e.si + b * e.co, q = Math.hypot(u / e.rx, v / e.rz); if (q > 1.3) continue; let t = null; if (q <= 1) t = e.y; else { const ang = Math.atan2(v / e.rz, u / e.rx) / rad, d = Math.hypot(u, v) * (1 - 1 / q); if (ang > e.escada[0] && ang < e.escada[1] && d < e.escada[2]) t = e.y * (1 - d / e.escada[2]); } if (t !== null && t <= lim && (h === null || t > h)) h = t; }
    return h;
  }
  const degrau = (x, z, y) => { for (const e of E) { const a = x - e.c[0], b = z - e.c[1], u = a * e.co - b * e.si, v = a * e.si + b * e.co; if (Math.hypot(u / e.rx, v / e.rz) <= 1 && y < e.y - .5) return true; } return false; };
  function empurra(x, z, y, r = RAIO, outros) {
    for (let n = 0; n < 3; n++) { let mexeu = false; const faz = (cx, cz, R) => { const a = x - cx, b = z - cz, d = Math.hypot(a, b); if (d < R + r) { const k = d > 1e-4 ? (R + r) / d : 0; x = cx + (k ? a * k : R + r); z = cz + b * k; mexeu = true; } };
      for (const s of perto(x, z)) { if (s.y[0] > y + 1.5 || s.y[1] < y + .28) continue; if (s.c) { faz(...s.c); continue; }
        const a = x - s.x, b = z - s.z; let u = a * s.co - b * s.si, v = a * s.si + b * s.co; const nu = Math.max(-s.hx, Math.min(s.hx, u)), nv = Math.max(-s.hz, Math.min(s.hz, v)), du = u - nu, dv = v - nv, d = Math.hypot(du, dv); if (d >= r) continue; mexeu = true;
        if (d > 1e-5) { u = nu + du / d * r; v = nv + dv / d * r; } else { const pu = s.hx - Math.abs(u), pv = s.hz - Math.abs(v); if (pu < pv) u = Math.sign(u || 1) * (s.hx + r); else v = Math.sign(v || 1) * (s.hz + r); } x = s.x + u * s.co + v * s.si; z = s.z - u * s.si + v * s.co; }
      if (outros) for (const o of outros) faz(o.x, o.z, o.r); if (!mexeu) break; }
    return [x, z];
  }
  // um passo: desvia dos obstáculos, não cai na água e não desce degrau alto
  function anda(x, z, y, dx, dz, outros) {
    for (const [a, b] of [[dx, dz], [dx, 0], [0, dz]]) { if (!a && !b) continue; const [nx, nz] = empurra(x + a, z + b, y, RAIO, outros), h = chao(nx, nz, y); if (h === null || h < y - .5 || degrau(nx, nz, y) || Math.hypot(nx - x, nz - z) > Math.hypot(dx, dz) + .6) continue; return [nx, nz, h]; }
    return [x, z, chao(x, z, y) ?? y];
  }
  const cheio = (x, y, z) => { for (const s of perto(x, z)) { if (y < s.y[0] || y > s.y[1]) continue; if (s.c) { if (Math.hypot(x - s.c[0], z - s.c[1]) < s.c[2] * (s.y[1] - s.y[0] > 2 && s.c[2] < 1.3 ? .45 : 1)) return true; continue; } const a = x - s.x, b = z - s.z; if (Math.abs(a * s.co - b * s.si) < s.hx + .12 && Math.abs(a * s.si + b * s.co) < s.hz + .12) return true; } return false; };
  function alcance(x, y, z, dx, dy, dz, d) { for (let t = .12; t <= d; t += .12) if (cheio(x + dx * t, y + dy * t, z + dz * t) || y + dy * t < .15) return Math.max(.3, t - .24); return d; }
  // caminho a pé por quadrados de 1 m (A*)
  let grade = null; const X0 = -58, Z0 = -42, NX = 112, NZ = 88;
  const monta = () => { grade = new Uint8Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i + .5, z = Z0 + j + .5, h = terra(x, z) ? 0 : null; if (h === null) continue; const d = degrau(x, z, 0), [a, b] = empurra(x, z, 0, .42); grade[j * NX + i] = !d && Math.hypot(a - x, b - z) < .05 && terra(x + .8, z) && terra(x - .8, z) && terra(x, z + .8) && terra(x, z - .8) ? 1 : 0; } };
  const livre = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ && grade[j * NX + i], quad = (x, z) => { let m = null, dm = 99; const a = Math.floor(x - X0), b = Math.floor(z - Z0); for (let r = 0; r < 7 && !m; r++) for (let i = a - r; i <= a + r; i++) for (let j = b - r; j <= b + r; j++) if (livre(i, j)) { const d = Math.hypot(i - a, j - b); if (d < dm) { dm = d; m = [i, j]; } } return m; };
  const reta = (a, b) => { const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) * 2.5); for (let i = 1; i < n; i++) if (!livre(Math.floor(a[0] + (b[0] - a[0]) * i / n - X0), Math.floor(a[1] + (b[1] - a[1]) * i / n - Z0))) return false; return true; };
  function caminho(de, ate) {
    if (!grade) monta(); const a = quad(...de), b = quad(...ate); if (!a || !b) return null; const ini = a[1] * NX + a[0], fim = b[1] * NX + b[0], g = new Float32Array(NX * NZ).fill(1e9), pai = new Int32Array(NX * NZ).fill(-1), fila = [[0, ini]]; g[ini] = 0;
    while (fila.length) { let m = 0; for (let i = 1; i < fila.length; i++) if (fila[i][0] < fila[m][0]) m = i; const [, k] = fila[m]; fila[m] = fila[fila.length - 1]; fila.pop(); if (k === fim) break; const i = k % NX, j = k / NX | 0; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { if (!u && !v || !livre(i + u, j + v) || u && v && !(livre(i + u, j) && livre(i, j + v))) continue; const q = (j + v) * NX + i + u, c = g[k] + Math.hypot(u, v); if (c < g[q]) { g[q] = c; pai[q] = k; fila.push([c + Math.hypot(i + u - b[0], j + v - b[1]), q]); } } }
    if (pai[fim] < 0 && fim !== ini) return null; const r = []; for (let k = fim; k >= 0; k = pai[k]) r.push([X0 + k % NX + .5, Z0 + (k / NX | 0) + .5]); r.reverse(); r[0] = de; const o = [r[0]]; let i = 0; while (i < r.length - 1) { let j = r.length - 1; while (j > i + 1 && !reta(r[i], r[j])) j--; o.push(r[j]); i = j; } return o;
  }
  return { chao, empurra, anda, alcance, caminho, terra, livre: (x, z) => { if (!grade) monta(); return !!livre(Math.floor(x - X0), Math.floor(z - Z0)); } };
}
