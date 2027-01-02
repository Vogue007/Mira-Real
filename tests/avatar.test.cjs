// NH Avatar Studio: nasce desligado, não leva chave nem endereço do provedor para a página e não toca nas arenas.
const fs=require('fs'),path=require('path'),assert=require('assert'),root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
assert.match(read('config.js'),/^\s*avatar: (true|'teste'),$/m);assert.match(read('index.html'),/id="bAvatar" hidden/);
const js=fs.readdirSync(path.join(root,'avatar')).filter(f=>/\.(js|html|css)$/.test(f));assert.ok(js.includes('embed.js'));
for(const f of js){const t=read('avatar/'+f);assert.ok(!/api\.meshy|msy_|MESHY_API_KEY|service_role/i.test(t),f);for(const m of t.matchAll(/from '(\.{1,2}\/[\w./-]+)\?v=\d+'/g))assert.ok(fs.existsSync(path.join(root,'avatar',m[1])),m[1]);}
assert.match(read('avatar/avatar.js'),/if \(!CFG\.avatar\)/);
assert.ok(!/localStorage|sessionStorage/.test(read('avatar/avatar.js')),'saldo e pedido só no banco');
assert.ok(!/avatar\/(avatar|palco|corpo|embed)\.js/.test(read('arena.js')),'arena.js não carrega o estúdio');
assert.deepEqual(read('index.html').match(/const avatar=.*?avatar\/(avatar|palco|corpo|embed)\.js'\)/g),["const avatar=window.NH_AVATAR?async x=>{if(!window.nhAvatar)await import('./avatar/embed.js')"],'no lobby, o estúdio só carrega pela porta da City, no toque e com a chave ligada');
const sql=read('supabase/migrations/20270102000000_nh_avatar.sql');assert.match(sql,/on_ boolean not null default false/);assert.match(sql,/photo_on boolean not null default false/);
const s2=read('supabase/migrations/20270107000000_nh_avatar_tentativas.sql');assert.match(s2,/price_cents = 2500, per_day = 2;/);assert.match(s2,/tries_total int not null default 4/);assert.ok(!/set on_ = true/.test(s2),'a mudança não liga o estúdio');
const p=read('tools/avatar/servidor/iniciar.mjs');assert.ok(!/SERVICE_ROLE/.test(p),'o programa não usa a chave mestra');assert.match(p,/E\.AVATAR_MESHY === 'sim' && E\.MESHY_API_KEY/);
console.log('avatar ok');
