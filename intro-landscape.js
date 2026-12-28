/* Opening sequence: show the landscape gate before the four-second clip. */
(function () {
  'use strict';
  const intro = document.getElementById('intro');
  const video = intro.querySelector('video');
  const gate = document.getElementById('rotOv');
  const rotate = document.getElementById('rotGo');
  const portrait = matchMedia('(orientation: portrait)');
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
    matchMedia('(pointer: coarse)').matches;
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches; // sem animação: só a imagem, por pouco tempo
  const duration = still ? 900 : 4000;
  let elapsed = 0, last = null, frame = 0, finished = false, started = false, playing = false, ready = false, fallbackAt = 0, playAttempt = 0;
  window.nhIntroActive = true;
  // Celulares compridos usam a versão panorâmica: enche a tela sem faixas nos lados e sem cortar o logotipo.
  const long = Math.max(innerWidth, innerHeight), short = Math.min(innerWidth, innerHeight);
  const clip = 'assets/' + (long / short > 1.95 ? 'intro-panoramica' : 'intro-horizontal');
  video.poster = clip + '.jpg'; video.src = clip + '.mp4';
  const blocked = () => mobile && portrait.matches;
  const canRun = () => !blocked() && !document.hidden && !finished;
  rotate.hidden = ios || typeof screen.orientation?.lock !== 'function';
  if (ios) document.getElementById('rotTxt').textContent = 'Para continuar, vire o celular. Se necessário, desative o bloqueio de rotação na Central de Controle.';
  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame); video.pause();
    intro.classList.add('sai');
    setTimeout(() => {
      video.removeAttribute('src'); video.load();
      intro.remove(); window.nhIntroActive = false;
      document.querySelectorAll('.screen').forEach(el => { el.inert = false; });
      document.dispatchEvent(new Event('nh:intro-done'));
    }, 350);
  }
  function tick(now) {
    frame = 0;
    if (!canRun()) { last = null; return; }
    if (!ready && now >= fallbackAt) ready = true; // slow or unavailable media: continue with the poster
    if (ready) {
      if (last !== null) elapsed += Math.max(0, now - last);
      last = now;
      if (elapsed >= duration) { finish(); return; }
    }
    frame = requestAnimationFrame(tick);
  }
  async function play() {
    if (still) { ready = true; return; }
    if (!canRun() || playing || video.ended) return;
    const attempt = ++playAttempt;
    playing = true;
    try {
      await video.play();
    } catch (e) {
      if (attempt !== playAttempt || !canRun()) return;
      video.muted = true; // automatic playback when the browser blocks audio
      try { await video.play(); } catch (_) { if (attempt === playAttempt) ready = true; }
    } finally { if (attempt === playAttempt) playing = false; }
  }
  video.addEventListener('playing', () => { if (canRun()) ready = true; else video.pause(); });
  video.addEventListener('error', () => { ready = true; });
  function sync() {
    if (blocked()) {
      if (!gate.open) { try { gate.showModal(); } catch (_) { gate.setAttribute('open', ''); } }
      ++playAttempt; playing = false; video.pause(); last = null; cancelAnimationFrame(frame); frame = 0;
      return;
    }
    if (gate.open) gate.close();
    if (!canRun()) { ++playAttempt; playing = false; video.pause(); last = null; cancelAnimationFrame(frame); frame = 0; return; }
    if (!started) { started = true; fallbackAt = performance.now() + 2000; }
    play();
    if (!frame) frame = requestAnimationFrame(tick);
  }
  gate.addEventListener('cancel', e => e.preventDefault());
  rotate.addEventListener('click', async () => {
    try { await screen.orientation.lock('landscape'); } catch (_) {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({navigationUI:'hide'});
        await screen.orientation.lock('landscape');
      } catch (_) { /* physical rotation remains required */ }
    }
    sync();
  });
  portrait.addEventListener ? portrait.addEventListener('change', sync) : portrait.addListener(sync);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('DOMContentLoaded', () => {
    if (!finished) document.querySelectorAll('.screen').forEach(el => { el.inert = true; });
    // Installed Android web apps may allow locking without a click.
    if (mobile && !ios && screen.orientation?.lock) { try { screen.orientation.lock('landscape').catch(() => {}); } catch (_) {} }
    sync();
  });
  window.nhRot = sync; // existing screen transitions keep enforcing landscape
  sync();
})();
