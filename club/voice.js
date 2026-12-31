// Voz por proximidade (WebRTC). Ouvir não pede permissão; o microfone só é pedido no toque do botão. Nada é gravado.
export function createVoice({ send, audio, onMic, onError }) {
  let n = 0, dev = null, up = null, down = null, prod = null, mic = null, dead = false, gen = 0; const wait = new Map(), cons = new Map(), early = [];
  const ask = (op, d = {}) => new Promise((ok, no) => { const k = ++n; wait.set(k, { ok, no, t: setTimeout(() => { wait.delete(k); no(Error('sem resposta')); }, 8000) }); send({ t: 'v', op, n: k, ...d }); });
  const wire = (tr, dir) => { tr.on('connect', ({ dtlsParameters }, ok, no) => ask('connect', { dir, dtls: dtlsParameters }).then(ok, no)); if (dir === 'send') tr.on('produce', ({ kind, rtpParameters }, ok, no) => ask('produce', { kind, rtp: rtpParameters }).then(r => ok({ id: r.id }), no)); };
  async function start() { const g = ++gen, { Device } = await import('./vendor/mediasoup-client.js'); drop(); const { caps } = await ask('caps'); if (dead || g !== gen) return; dev = new Device(); await dev.load({ routerRtpCapabilities: caps }); const t = await ask('transport', { dir: 'recv', caps: dev.recvRtpCapabilities || dev.rtpCapabilities }); if (dead || g !== gen) return; down = dev.createRecvTransport(t); wire(down, 'recv'); for (const m of early.splice(0)) consume(m); }
  async function consume(m) { if (!down) return early.push(m); try { const c = await down.consume({ id: m.consumer, producerId: m.producer, kind: m.kind, rtpParameters: m.rtp }); if (dead) return c.close(); cons.get(m.id)?.close(); cons.set(m.id, c); audio.add(m.id, c.track); send({ t: 'v', op: 'ready', id: m.id }); } catch (e) { console.warn('voz', e); } }
  function drop() { prod = null; up?.close(); down?.close(); up = down = null; cons.forEach((c, id) => { c.close(); audio.remove(id); }); cons.clear(); }
  function release() { mic?.getTracks().forEach(t => t.stop()); mic = null; }
  return {
    start: () => start().catch(e => { if (!dead) { console.warn('voz', e); onError('A voz não está disponível agora. O chat continua funcionando.'); } }), get on() { return !!(prod && !prod.paused && mic); }, get capturing() { return !!mic; },
    async toggle() {
      if (this.on) { prod.close(); prod = null; up?.close(); up = null; release(); onMic(false); await ask('mic', { on: false }).catch(() => {}); return false; } // solta o microfone de verdade ao desligar
      if (!navigator.mediaDevices?.getUserMedia) { onError('Este endereço não libera o microfone (precisa de https). Use o chat.'); return false; }
      try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { onError(e.name === 'NotFoundError' ? 'Nenhum microfone encontrado. Use o chat.' : 'Microfone sem permissão. Você pode usar o chat.', 'negado'); return false; }
      if (dead) { release(); return false; }
      try { if (!dev) await start(); const t = await ask('transport', { dir: 'send' }); up = dev.createSendTransport(t); wire(up, 'send'); prod = await up.produce({ track: mic.getAudioTracks()[0], stopTracks: false, codecOptions: { opusDtx: true, opusFec: true } }); onMic(true); return true; } catch (e) { console.warn('voz', e); release(); up?.close(); up = dev = null; onError('Não foi possível ligar a voz agora. Use o chat.'); return false; }
    },
    message(m) { if (m.op === 're') { const w = wait.get(m.n); if (!w) return; wait.delete(m.n); clearTimeout(w.t); m.err ? w.no(Error(m.err)) : w.ok(m); } else if (m.op === 'consume') consume(m); else if (m.op === 'gone') { cons.get(m.id)?.close(); cons.delete(m.id); audio.remove(m.id); } },
    reset() { release(); drop(); onMic(false); }, close() { if (dead) return; dead = true; wait.forEach(w => clearTimeout(w.t)); wait.clear(); release(); drop(); },
  };
}
