// Service worker do Neewhonor: abre rápido, guarda modelos e bibliotecas, e mostra notificações.
const V = 'nh-v147-personagens';
const CORE = ['./', 'index.html', 'nh-lobby.css', 'nh-screens.css', 'nh-modes.css', 'nh-rooms.css', 'nh-result.css', 'result-stage.js', 'nh-game.css', 'nh-hud.css', 'nh-wallet.css', 'nh-fit.css', 'nh-season.css', 'nh-home.css', 'lobby-hero.js', 'nh-gear.js', 'personagens.js', 'nh-gear.css', 'lobby-pose.js', 'assets/lobby/hangar.webp', 'season-ui.js', 'coin-magic.js', 'nh-hud.js', 'assets/hud/kit.webp', 'assets/hud/granada.webp', 'assets/hud/rajdhani-600.woff2', 'assets/hud/rajdhani-700.woff2', 'nh-lobby.js', 'i18n.js', 'tutorials.js', 'intro-landscape.js', 'ar-calibration.js', 'clip.js', 'vm3d.js', 'camera-training.js', 'combat-fx.js', 'arena.js', 'look.js', 'loading-tips.js', 'maps.js', 'prone-ground.js', 'public-arena.js', 'room-maps.js', 'room-spawns.js', 'kyc-doc.js', 'kyc-auto.js', 'real-rooms.js', 'real-rooms.css', 'challenge-invites.js', 'public-queue.js', 'public-survival.js', 'coin-fx.js', 'public-extraction.js', 'public-extraction.css', 'extraction-fx.js', 'public-wallet.js', 'public-wallet.css', 'affiliate.js', 'affiliate.css', 'public-arena.css', 'public-result.js', 'public-clip.js', 'public-replay.js', 'public-map.js', 'public-map-layout.js', 'public-minimap.js', 'light-models.js', 'heal-fx.js', 'honor-play.js', 'honor-map.js', 'honor-kit.js', 'honor-parts.js', 'honor-vehicles.js', 'morro-shops.js', 'honor-build.js', 'honor-place.js', 'honor-maps.js', 'morro-layout.js', 'morro-map.js', 'industrial-layout.js', 'industrial-map.js', 'assets/honor/thumb_vale.webp', 'assets/honor/thumb_morro.webp', 'assets/honor/thumb_industrial.webp', 'honor-fx.js', 'honor-magic.js', 'honor-post.js', 'honor-sound.js', 'honor-field.js', 'honor-layout.js', 'honor-world.js', 'honor-config.js', 'assets/vendor/meshopt_simplifier.js', 'showcase.js', 'slim-textures.js', 'holo.js', 'skins-catalog.js', 'skins-ui.js', 'skin-viewer.js', 'weapon-paint.js', 'peer-paint.js', 'config.js', 'countries.js', 'wallet.js', 'nh-wallet.js', 'assets/carteira/nx.webp', 'assets/vendor/qrcode.js', 'manifest.webmanifest', 'favicon.ico',
  'assets/logo.png', 'assets/herois.webp', 'assets/banner.jpg', 'assets/intro-horizontal.jpg', 'assets/intro-panoramica.jpg', 'assets/sala.webp', 'assets/dm-400.ttf', 'assets/dm-700.ttf', 'assets/bc-700.ttf', 'assets/bc-700i.ttf',
  'assets/voz/f1.mp3', 'assets/voz/f2.mp3', 'assets/voz/f3.mp3', 'assets/voz/f4.mp3', 'assets/voz/f5.mp3', 'assets/voz/f-queda.mp3', 'assets/voz/m1.mp3', 'assets/voz/m2.mp3', 'assets/voz/m3.mp3', 'assets/voz/m4.mp3', 'assets/voz/m5.mp3', 'assets/voz/m-queda.mp3',
  'sound3d.js', 'assets/vendor/steam-audio/processor.js', 'assets/vendor/steam-audio/phonon_bindings.js', 'assets/sfx/pulo1.wav', 'assets/sfx/pulo2.wav', 'assets/sfx/pulo3.wav', 'assets/sfx/queda1.wav', 'assets/sfx/queda2.wav', 'assets/sfx/queda3.wav', 'assets/sfx/quique1.wav', 'assets/sfx/quique2.wav', 'assets/sfx/quique3.wav', 'assets/sfx/parede1.wav', 'assets/sfx/parede2.wav', 'assets/sfx/parede3.wav', 'assets/sfx/zunido1.wav', 'assets/sfx/zunido2.wav', 'assets/sfx/zunido3.wav', 'assets/sfx/arremesso.wav', 'assets/sfx/vitoria.mp3', 'assets/sfx/derrota.mp3', 'assets/sfx/bomba1.mp3', 'assets/sfx/bomba2.mp3', 'assets/sfx/bomba3.mp3', 'assets/sfx/bomba-longe.mp3',
  'assets/equip/luna.webp', 'assets/equip/raven.webp', 'assets/equip/atlas.webp', 'assets/equip/maya.webp', 'assets/equip/kaio.webp', 'assets/equip/pistol.webp', 'assets/equip/rifle.webp', 'assets/equip/sniper.webp', 'assets/equip/mpistol.webp', 'assets/equip/smg.webp', 'assets/equip/carbine.webp',
  'assets/salas/vale.webp', 'assets/salas/morro.webp', 'assets/salas/industrial.webp', 'assets/salas/amigos.webp',
  'assets/modos/m-industrial.webp', 'assets/modos/m-equipe.webp', 'assets/modos/m-vale.webp', 'assets/modos/m-morro.webp', 'assets/modos/m-indique.webp', 'assets/modos/taca.webp', 'assets/modos/industrial-fundo.webp',
  'assets/temporada/fundo.webp', 'assets/temporada/cup.webp', 'assets/temporada/ticket.webp', 'assets/temporada/nx.webp', 'assets/temporada/stack.webp', 'assets/temporada/giro.webp', 'assets/temporada/m0.webp', 'assets/temporada/m1.webp', 'assets/temporada/m2.webp', 'assets/temporada/m3.webp', 'assets/temporada/m4.webp', 'assets/temporada/n1.webp', 'assets/temporada/n2.webp', 'assets/temporada/n3.webp',
  'icons/icon-192.png', 'icons/icon-96.png', 'icons/badge-96.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const CACHEABLE = /^https:\/\/(cdn\.jsdelivr\.net|storage\.googleapis\.com|tfhub\.dev|www\.kaggle\.com|fonts\.(googleapis|gstatic)\.com)\//;
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url), same = u.origin === location.origin;
  if (same && u.pathname.startsWith('/downloads/')) return; // APK direto da rede, sem fallback ou cache do jogo
  if (same && u.pathname.startsWith('/admin')) return; // painel admin: sempre da rede, nunca no cache do jogo
  if (r.mode === 'navigate') { // página: rede primeiro (pega atualizações), cache se estiver sem internet
    // 'no-cache' confere com o site: sem isso o navegador podia reabrir uma página antiga depois de fechar sozinho
    e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' }).then(res => { if (res.ok && /^\/(index\.html)?$/.test(u.pathname)) { const cp = res.clone(); caches.open(V).then(c => c.put('index.html', cp)); } return res; })
      .catch(() => caches.match('index.html')));
    return;
  }
  if (same && /\.(mp4|webm)$/.test(u.pathname)) return; // vídeo: direto da rede (o navegador pede por partes)
  if (!same && !CACHEABLE.test(r.url)) return;
  if (same && /\.(js|css|webmanifest)$/.test(u.pathname)) { // código do jogo: rede primeiro, para nunca misturar versões
    e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => caches.match(r, { ignoreSearch: true })));
    return;
  }
  // arquivos: usa o que está guardado e atualiza por trás
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(r, { ignoreSearch: same });
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
// Convite de desafio privado com o jogo fechado: o aviso vem do servidor das salas.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (_) {}
  const old = d.until && Date.now() > d.until, title = d.title || 'NEEWHONOR';
  e.waitUntil(self.registration.showNotification(title, { body: old ? '' : d.body || '', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'convite', renotify: true, vibrate: [120, 60, 120], data: { convite: true } }));
});
self.addEventListener('notificationclick', e => {
  const convite = !!e.notification.data?.convite; e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if ('focus' in c) { if (convite) c.postMessage({ t: 'convite' }); return c.focus(); }
    return self.clients.openWindow(convite ? './#convite' : './');
  }));
});
