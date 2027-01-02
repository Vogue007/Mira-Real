// As escolhas do jogador moram na conta: roda o bloco de verdade do index.html com um serviço de contas de mentira.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = read('index.html'), a = html.indexOf('const PREF={'), b = html.indexOf('function afterIntro(', a); assert(a > 0 && b > a);
const cloud = {}; let puts = 0, down = false;
const W = { user: null, fresh: false, prefs: () => ({ ...cloud[W.user.id] }), prefsSave: async p => { puts++; if (down) throw Error('rede'); cloud[W.user.id] = { ...cloud[W.user.id], ...p }; } };
const c = vm.createContext({ window: {}, NW: () => W, CHARS: [['luna'], ['kaio'], ['maya']], WEAPONS: { pistol: {}, smg: {} }, COLORS: [['a', '#1'], ['b', '#2']], SKINS: [0, 1, 2, 3], Object, Promise, NEWSTATS: () => ({ games: 0 }), matchMedia: () => ({ matches: false }), localStorage: { getItem: () => null }, console: { warn() {} }, setTimeout: () => 0, clearTimeout() {} });
vm.runInContext(`let prof=null,running=false,room={code:''},wp='pistol';const saveProf=()=>{},useProf=()=>{},drawChars=()=>{},setWeapon=k=>{wp=k;keepPref('wp',k)};${html.slice(a, b)};globalThis.G={set p(v){prof=v},get p(){return prof},get wp(){return wp},set run(v){running=v},keepPref,syncPrefs,pushPrefs}`, c);
const G = c.G, go = async () => { G.syncPrefs(); await G.pushPrefs(); };
(async () => {
  W.user = { id: 'x' }; W.fresh = true; G.p = { uid: 'x', color: '#1', char: 'kaio' }; await go(); assert.deepEqual(cloud.x, { char: 'kaio' }, 'conta antiga sobe o que foi escolhido, sem a cor padrão');
  G.keepPref('wp', 'smg'); await G.pushPrefs(); assert.equal(cloud.x.wp, 'smg'); const n = puts; await go(); assert.equal(puts, n, 'sem mudança não grava');
  W.user = null; G.syncPrefs(); W.user = { id: 'x' }; G.p = { uid: 'x', color: '#1' }; await go(); assert.equal(G.p.char, 'kaio'); assert.equal(G.wp, 'smg', 'aparelho novo recebe personagem e arma');
  W.user = null; G.syncPrefs(); G.keepPref('char', 'maya'); W.user = { id: 'x' }; await go(); assert.equal(cloud.x.char, 'maya', 'troca feita fora da conta vale ao voltar');
  down = true; G.keepPref('char', 'luna'); await G.pushPrefs(); assert.equal(G.p.pend.char, 1); down = false; await go(); assert.equal(cloud.x.char, 'luna', 'rede de volta: grava');
  cloud.y = { char: 'hacker', wp: 'toString', city: 9, skin: 1.5 }; W.user = { id: 'y' }; G.p = { uid: 'y', color: '#1', char: 'kaio' }; G.run = true; G.syncPrefs(); assert.equal(G.p.pend, undefined, 'nada troca no meio da partida'); G.run = false; await go(); assert.equal(G.p.char, 'kaio'); assert.equal(G.p.wp, undefined, 'valor estranho é ignorado');
  W.user = { id: 'z' }; W.fresh = false; G.p = { uid: 'z', char: 'maya' }; await go(); assert.equal(cloud.z, undefined, 'espera o servidor responder');
  assert.match(html, /syncAcc\(\);syncPrefs\(\);/); assert.match(read('wallet.js'), /W\.logout = async \(\) => \{ try \{ await Promise\.race\(\[window\.nhPrefsFlush/);
  const sql = read('supabase/migrations/20270108000000_account_settings.sql'); assert.match(sql, /enable row level security/); assert.match(sql, /revoke all on function[^;]+from public, anon;/); assert.match(html, /syncPrefs\(\);syncCfg\(\);/); assert(!html.includes('só neste celular.'), 'a foto agora vai para a conta');
  console.log('PASS: escolhas guardadas na conta');
})().catch(e => { console.error(e); process.exit(1); });
