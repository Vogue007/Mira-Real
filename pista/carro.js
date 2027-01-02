// Como o carro anda: pneus, motor, freio, inclinação da pista e muro. Só números; o mesmo código roda nos testes sem tela.
// Passo fixo de 1/120 s: a mesma direção dá sempre o mesmo tempo, em aparelho rápido ou lento.
import { T, MEIA, ZEBRA, projeta, ponto, SETORES } from './tracado.js?v=1';
export const DT = 1 / 120, LARGADA = -7; // metros antes da linha
const G = 9.81, A = 1.24, B = 1.33, L = A + B, MEIO = 1.9, LADO = .8; // eixos e cantos do carro
const ACEITA = { asfalto: 1.3, grama: .62 }, PICO = .15, FORCA = 180, ARRASTO = .00074, FREIO = 11.5, GIRO = .62;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sinal = Math.sign;
// pneu: força cresce com o escorregamento até PICO e depois cai um pouco
const pneu = s => { const x = s / PICO, a = Math.abs(x); return sinal(x) * (a < 1 ? a * (1.5 - .5 * a * a) : Math.max(.86, 1 - .05 * (a - 1))); };

export function criaCarro() {
  const c = { x: 0, z: 0, y: 0, yaw: 0, u: 0, v: 0, r: 0, volante: 0, roda: 0, acel: 0, freio: 0, mao: 0, p: null, prog: LARGADA, ax: 0, ay: 0, escorrega: 0, travada: 0, grama: 0, zebra: 0, batida: 0, marcha: 1, rpm: 900, t: 0, volta: null, setores: [], contra: 0, rodas: 0 };
  c.larga = () => poe(c, LARGADA, 1.9); c.larga(); return c;
}
export function poe(c, prog, d = 0) { const q = ponto(prog, d); Object.assign(c, { x: q.x, z: q.z, y: q.y, yaw: Math.atan2(-q.tx, -q.tz), u: 0, v: 0, r: 0, volante: 0, roda: 0, acel: 0, freio: 0, mao: 0, ax: 0, ay: 0, escorrega: 0, travada: 0, batida: 0, contra: 0, prog }); c.p = projeta(c.x, c.z); return c; }
export function novaVolta(c) { c.larga(); c.t = 0; c.volta = null; c.setores = []; }

// cmd: volante -1 (esquerda) a 1 (direita), acel 0 a 1, freio 0 a 1, mao 0 ou 1
export function passo(c, cmd, conta = true) {
  const dt = DT, p = c.p, vel = Math.hypot(c.u, c.v); c.batida = 0;
  // comandos com um pouco de tempo de resposta: teclado e botão ficam suaves
  const alvo = clamp(cmd.volante, -1, 1), rapido = (alvo === 0 || sinal(alvo) !== sinal(c.volante) ? 7.5 : 4.6 - Math.min(1.6, vel * .035)); c.volante += clamp(alvo - c.volante, -rapido * dt, rapido * dt);
  c.acel += (clamp(cmd.acel, 0, 1) - c.acel) * Math.min(1, dt * 9); c.freio += (clamp(cmd.freio, 0, 1) - c.freio) * Math.min(1, dt * 12); c.mao = cmd.mao ? 1 : 0;
  // chão embaixo do carro
  const fora = Math.abs(p.d) - MEIA, grama = clamp((fora - (p.zebra > .3 ? ZEBRA : 0) + .5) / 1.2, 0, 1); c.grama += (grama - c.grama) * Math.min(1, dt * 14); c.zebra = p.zebra > .3 && fora > -.8 && fora < ZEBRA + .8 ? 1 : 0;
  const mu = ACEITA.asfalto + (ACEITA.grama - ACEITA.asfalto) * c.grama, cara = -Math.sin(c.yaw) * p.tx - Math.cos(c.yaw) * p.tz, atras = c.u < -.5;
  // força para a frente. Freio com o carro parado vira ré
  let fx = 0; const re = c.freio > .1 && c.u < .6 && c.acel < .1;
  if (re) { fx = c.u > -7 ? -4.2 * c.freio : 0; } else { if (c.acel > .02) fx += atras ? FREIO * c.acel : Math.min(8.4, FORCA / Math.max(8, c.u)) * c.acel; if (c.freio > .02) fx -= FREIO * c.freio * sinal(c.u) * Math.min(1, Math.abs(c.u)); if (c.mao) fx -= 4.5 * sinal(c.u) * Math.min(1, Math.abs(c.u) * .5); if (c.acel < .05 && c.freio < .05) fx -= .9 * sinal(c.u) * Math.min(1, Math.abs(c.u)); }
  const tetoX = mu * G * (fx > 0 ? .72 : .96); fx = clamp(fx, -tetoX, tetoX); const usoX = Math.abs(fx) / (mu * G);
  fx -= ARRASTO * c.u * Math.abs(c.u) + (.12 + c.grama * (2.2 + Math.abs(c.u) * .1)) * sinal(c.u) * Math.min(1, Math.abs(c.u)) + G * p.sobe * cara;
  // direção: o volante pede escorregamento de pneu, não um ângulo fixo. No talo, a frente fica sempre no ponto de maior aderência, e ao soltar o carro se endireita sozinho.
  const un = Math.max(3, Math.abs(c.u)), sf = Math.atan2(c.v + A * c.r, un), st = Math.atan2(c.v - B * c.r, un), ajuda = clamp((vel - 2) / 6, 0, 1), livre = c.volante * GIRO * (1 - .35 * clamp(vel / 14, 0, 1)), preso = sf + c.volante * PICO * 1.02;
  c.roda = clamp(livre + (preso - livre) * ajuda, -GIRO, GIRO); if (atras) c.roda = c.volante * GIRO * .7;
  const peso = mu * G, circulo = Math.sqrt(Math.max(.2, 1 - usoX * usoX * .8));
  let ff = -pneu(sf - c.roda) * peso * circulo, ft = -pneu(st) * peso * (c.mao ? .5 : 1.1) * (c.mao ? 1 : Math.sqrt(Math.max(.25, 1 - usoX * usoX * .7)));
  const ay = (ff * Math.cos(c.roda) * B + ft * A) / L - G * p.inclina * cara, wr = (ff * Math.cos(c.roda) * A * B / L - ft * A * B / L) / 1.28;
  const du = fx - Math.abs(ff * Math.sin(c.roda)) * .35 * sinal(c.u) + c.v * c.r, dv = ay - c.u * c.r;
  c.u += du * dt; c.v += dv * dt; c.r += wr * dt; c.r *= 1 - dt * (1.1 + 7 * clamp((Math.abs(st) - .45) / .4, 0, 1)); // de lado demais, o giro morre antes de rodar por completo
  // devagar o modelo de pneu não serve: o carro segue a direção das rodas
  if (vel < 5) { const k = Math.min(1, dt * 14) * (1 - vel / 5); c.r += (c.u * Math.tan(c.roda) / L - c.r) * k; c.v -= c.v * k; } if (vel < .25 && !c.acel && !re) { c.u *= .9; c.v *= .9; c.r *= .9; }
  // freio, motor e aderência medidos, para o som, a câmera e a fumaça
  c.ax += (fx - c.ax) * Math.min(1, dt * 8); c.ay += (ay - c.ay) * Math.min(1, dt * 8); c.escorrega = clamp((Math.max(Math.abs(st), Math.abs(sf - c.roda)) - PICO * 1.05) / .2, 0, 1) * clamp(vel / 6, 0, 1); if (c.mao && vel > 4) c.escorrega = Math.max(c.escorrega, .6); c.travada = c.freio > .8 && vel > 8 ? .35 : 0;
  // anda. yaw 0 olha para -z; positivo gira para a esquerda, como na cidade. v positivo = para a direita
  const fxw = -Math.sin(c.yaw), fzw = -Math.cos(c.yaw), rxw = -fzw, rzw = fxw; c.x += (fxw * c.u + rxw * c.v) * dt; c.z += (fzw * c.u + rzw * c.v) * dt; c.yaw -= c.r * dt; c.rodas += c.u * dt / .335;
  let q = projeta(c.x, c.z, p.i);
  // muro: o canto que passou volta para dentro, o carro perde velocidade e é empurrado para ficar de lado com ele
  const sf2 = -Math.sin(c.yaw), cf2 = -Math.cos(c.yaw), al = sf2 * q.tx + cf2 * q.tz, lat = -sf2 * q.tz + cf2 * q.tx, meia = Math.abs(lat) * MEIO + Math.abs(al) * LADO, passou = q.d > 0 ? q.d + meia - q.muroD : q.d - meia + q.muroE;
  if (q.d > 0 ? passou > 0 : passou < 0) { const nx = -q.tz, nz = q.tx, rx = -cf2, rz = sf2; c.x -= nx * passou; c.z -= nz * passou; let vx = sf2 * c.u + rx * c.v, vz = cf2 * c.u + rz * c.v; const vn = vx * nx + vz * nz, lado = sinal(q.d); if (vn * lado > 0) { const vt = vx * q.tx + vz * q.tz, perde = Math.min(.5, Math.abs(vn) * .03 + .0016), nt = vt * (1 - perde), nn = -vn * .22; vx = q.tx * nt + nx * nn; vz = q.tz * nt + nz * nn; c.u = vx * sf2 + vz * cf2; c.v = vx * rx + vz * rz; c.batida = Math.abs(vn); const torto = Math.asin(clamp(lat * sinal(al || 1), -1, 1)); c.r = -torto * Math.min(4, 1 + Math.abs(vn) * .3) * sinal(al || 1); } q = projeta(c.x, c.z, q.i); }
  // progresso e cronômetro
  const antes = c.prog; let ds = q.s - p.s; if (ds > T.L / 2) ds -= T.L; else if (ds < -T.L / 2) ds += T.L; c.prog += ds; c.p = q; c.y = q.y; c.contra = cara < -.35 && c.u > 3 ? c.contra + dt : 0;
  if (conta && c.volta === null) { c.t += dt; for (let i = c.setores.length; i < 3; i++) { const m = i < 2 ? SETORES[i] * T.L : T.L; if (c.prog < m) break; const t = c.t - dt * (c.prog - m) / Math.max(1e-6, c.prog - antes); c.setores.push(t); if (i === 2) c.volta = t; } }
  // câmbio só para o som e o painel
  const fim = [0, 13, 22, 32, 43, 70], vv = Math.abs(c.u); if (vv > fim[c.marcha] && c.marcha < 5) c.marcha++; else if (c.marcha > 1 && vv < fim[c.marcha - 1] * .8) c.marcha--; const gira = 1500 + 5600 * clamp(vv / fim[c.marcha], 0, 1.05); c.rpm += (Math.max(950 + c.acel * 1500 * (vv < 2 ? 1 : 0), gira) - c.rpm) * Math.min(1, dt * 12); return c;
}
