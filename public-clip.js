// Gravação da eliminação: envio para quem caiu, recebimento e tela de vídeo.
// Usa uma conexão só para o vídeo, para não atrasar os comandos de quem continua jogando.
const PIECE = 24000, PACE = 60, SHOW = 10; // ~3 Mbit/s no envio; mostra os 10 s finais
function link(server, first) { const w = new WebSocket(server); w.binaryType = 'arraybuffer'; w.greet = m => { if (m.t === 'hello') w.send(JSON.stringify(first)); }; return w; }

export function upload(server, k, c) {
  const w = link(server, { t: 'clipput', k, type: c.type, size: c.blob.size, secs: Math.round(c.secs * 10) / 10 }); setTimeout(() => w.close(), 40000);
  w.onmessage = async e => { const m = JSON.parse(e.data); w.greet(m); if (m.t !== 'clipgo') return;
    const data = await c.blob.arrayBuffer(); let i = 0;
    const next = () => { if (w.readyState !== 1) return; if (w.bufferedAmount < PIECE * 3) { w.send(data.slice(i, i + PIECE)); i += PIECE; } if (i < data.byteLength) setTimeout(next, PACE); }; next(); };
}
export function download(server, k, info) {
  return new Promise(ok => { const w = link(server, { t: 'clipget', k }); w.onclose = () => ok(null); setTimeout(() => w.close(), 25000);
    w.onmessage = e => { if (typeof e.data === 'string') return w.greet(JSON.parse(e.data)); ok({ blob: new Blob([e.data], { type: info.type }), type: info.type, secs: info.secs }); w.close(); }; });
}
let shut = null;
export function play(c) {
  shut?.(); const wrap = document.createElement('div'), note = document.createElement('p'), v = document.createElement('video'), bar = document.createElement('div'), again = document.createElement('button'), close = document.createElement('button');
  wrap.id = 'pubReplay'; const label = document.createElement('span'); label.textContent = c.note.trim(); note.append(label); if (c.name) note.append(' ' + c.name);
  v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(c.blob); again.type = close.type = 'button'; const en = window.NHI18N?.lang; again.textContent = c.save && { en: 'Watch again', es: 'Ver otra vez' }[en] || 'Rever'; close.textContent = c.save && { en: 'Close', es: 'Cerrar' }[en] || 'Fechar'; bar.append(again, close); wrap.append(v, note, bar); document.getElementById('pub').appendChild(wrap);
  let from = 0; // o vídeo tem de 10 a 20 s: começa nos 10 finais
  const go = () => { try { v.currentTime = from; } catch (e) {} v.play().catch(() => {}); };
  if (c.save) { const keep = document.createElement('button'); keep.type = 'button'; keep.className = 'gold'; keep.textContent = c.save; keep.onclick = () => window.CLIP.share(c, 'NEEWHONOR'); bar.prepend(keep); wrap.classList.add('notr'); } // celular: abre o menu do aparelho com Salvar vídeo; computador: baixa o arquivo
  v.onloadedmetadata = () => { const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : c.secs; from = Math.max(0, d - SHOW); if (from) go(); };
  v.onerror = () => { label.textContent = 'Este aparelho não conseguiu abrir a gravação.'; };
  again.onclick = go; close.onclick = shut = () => { shut = null; v.pause(); URL.revokeObjectURL(v.src); v.removeAttribute('src'); wrap.remove(); window.nhAudioKick?.(); };
  v.play().catch(() => {}); // dentro do toque: libera o som no iPhone
}
