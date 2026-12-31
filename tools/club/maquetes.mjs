// Miniaturas douradas da mesa: caixas de verdade dos mapas do jogo, só o miolo. Uso: node tools/club/maquetes.mjs
import fs from 'node:fs'; const out = {}, R = 74;
for (const [id, f] of [['morro', 'morro-layout'], ['vale', 'honor-layout'], ['industrial', 'industrial-layout']]) {
  const { BOXES, PLAZA_Y } = await import(`../../${f}.js`), list = BOXES.filter(b => Math.hypot(b.x, b.z) + Math.max(b.hw, b.hd) < R && (b.y1 - b.y0) * Math.max(b.hw, b.hd) > 1.5).sort((a, b) => b.hw * b.hd * (b.y1 - b.y0) - a.hw * a.hd * (a.y1 - a.y0)).slice(0, 420);
  out[id] = list.map(b => [b.x, (b.y0 + b.y1) / 2 - PLAZA_Y, b.z, b.hw, (b.y1 - b.y0) / 2, b.hd, Math.atan2(-b.s, b.c)].map(v => +v.toFixed(2))); console.log(id, list.length);
}
fs.writeFileSync(new URL('../../club/assets/maquetes.json', import.meta.url), JSON.stringify({ raio: R, mapas: out }));
