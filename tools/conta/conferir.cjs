// Confere no jogo de verdade que as escolhas ficam na conta (sair e entrar, outro aparelho, outra conta, sem servidor). O serviço de contas é de mentira.
// Uso: node conferir.cjs PASTA [escolhas|ajustes], com three@0.170.0 instalado nela e sb.mjs = @supabase/supabase-js@2 empacotado (esbuild --bundle --format=esm).
const http=require('http'),fs=require('fs'),path=require('path'),{chromium}=require('playwright'),R=path.join(__dirname,'../..'),T=process.argv[2];
const TY={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'};
const cfg={},NUM=['games','wins','kills','deaths','shots','hits'];let some=false,semTabela=false;const users={};const mk=(id,nick)=>users[id]={id,aud:'authenticated',role:'authenticated',email:id+'@t.nh',app_metadata:{},user_metadata:{nick},identities:[],created_at:'2026-01-01'};mk('ana','Ana');mk('beto','Beto');
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),ses=u=>({access_token:b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub:u,exp:4e9})+'.eA',token_type:'bearer',expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,refresh_token:'r'+u,user:users[u]});
let puts=0,fail=false,bad=0;const ok=(n,v,x)=>{if(!v)bad++;console.log(v?'ok   ':'FALHA',n,v?'':x??'')};
(async()=>{
const s=http.createServer((q,r)=>{const f=path.join(R,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':TY[path.extname(f)]||'application/octet-stream'});r.end(d)})});await new Promise(f=>s.listen(0,f));
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
const dev=async()=>{const c=await b.newContext({viewport:{width:844,height:390},serviceWorkers:'block'}),p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));
 await p.route(/\.glb/,r=>r.abort()); // sem os modelos 3D: aqui só interessa o que fica guardado
 await p.route(u=>u.hostname!=='localhost',async r=>{const q=r.request(),u=new URL(q.url()),j=(b,st=200)=>r.fulfill({status:st,headers:H,contentType:'application/json',body:JSON.stringify(b)});
  if(u.href.includes('@supabase/supabase-js'))return r.fulfill({headers:H,contentType:'text/javascript',body:fs.readFileSync(path.join(T,'sb.mjs'))});
  const m=u.href.split('three@0.170.0/')[1];if(m)return r.fulfill({headers:H,contentType:'text/javascript',body:fs.readFileSync(T+'/node_modules/three/'+m.split('?')[0])});
  if(!u.hostname.endsWith('supabase.co'))return r.abort();if(q.method()==='OPTIONS')return r.fulfill({status:200,headers:H});
  let who=null;try{who=JSON.parse(Buffer.from(q.headers().authorization.split('.')[1],'base64url')).sub}catch(e){}
  const P=u.pathname,d=q.postDataJSON?.()||{};
  if(P==='/auth/v1/verify')return j(ses(d.email.split('@')[0]));if(P==='/auth/v1/logout')return r.fulfill({status:204,headers:H});
  if(P==='/auth/v1/user'){if(q.method()==='PUT'){puts++;if(fail)return j({msg:'x'},500);Object.assign(users[who].user_metadata,d.data)}return j(users[who])}
  if(P.endsWith('/ensure_profile')||P.endsWith('/wallet'))return j({nick:users[who].user_metadata.nick,nick_left:1,color:null,balance:0,promo:0});
  if(P.endsWith('/contact_info'))return j({country:'BR',city:'Recife',phone:'+5581999999999'});
  if(P.endsWith('/settings_get')||P.endsWith('/settings_set')){if(semTabela)return j({code:'PGRST202',message:'Could not find the function public.settings_get'},404);const c=cfg[who]||(cfg[who]={stats:{}});if(P.endsWith('_get'))return j(c);
   const{add,op,...o}=d.p;Object.assign(c,o);if(add&&op!==c.op){for(const k in add)c.stats[k]=(c.stats[k]||0)+add[k];c.op=op}if(some){some=false;return r.abort()}return j({stats:c.stats,op:c.op})}
  if(P.endsWith('/skins_info'))return j({equipped:null,skins:[]});return j(null)});
 await p.addInitScript(()=>{localStorage.nh_lang='pt';sessionStorage.nh_intro='1'});
 p.abre=async()=>{await p.goto(`http://localhost:${s.address().port}/`,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.NHLobbyBridge&&window.NHW?.ready,null,{timeout:60000});await p.waitForTimeout(900)};
 p.entra=async u=>{await p.evaluate(u=>NHW.verify(u+'@t.nh','123456'),u);await p.waitForFunction(()=>NHW.info?.nick);await p.waitForTimeout(1200)};
 p.sai=async()=>{await p.evaluate(()=>NHW.logout());await p.waitForTimeout(400)};
 p.tem=async()=>{await p.waitForFunction(()=>{const t=document.getElementById('nhOperatorName').textContent.toLowerCase();return t&&t.startsWith(NHLobbyBridge.character().slice(0,4))},null,{timeout:1500}).catch(()=>{});return p.evaluate(()=>{const x=JSON.parse(localStorage.mr_profile);return[NHLobbyBridge.character(),NHLobbyBridge.weapon(),x.name,document.getElementById('nhOperatorName').textContent,x.sex||'',x.city||''].join()})};
 p.usa=(c,w)=>p.evaluate(([c,w])=>{c&&NHLobbyBridge.equipCharacter(c);w&&NHLobbyBridge.equipWeapon(w)},[c,w]);await p.abre();return p};
const eq=async(n,p,v)=>{let g='';for(let i=0;i<40&&!g.startsWith(v);i++){if(i)await p.waitForTimeout(250);g=await p.tem()}ok(n,g.startsWith(v),g)};
const parte=process.argv[3];if(parte!=='ajustes'){const A=await dev();await A.entra('ana');await A.usa('kaio','smg');await A.sai();ok('grava antes de sair',users.ana.user_metadata.nh_char==='kaio'&&users.ana.user_metadata.nh_wp==='smg',JSON.stringify(users.ana));
await A.entra('ana');await eq('mesmo aparelho',A,'kaio,smg,Ana,Kaio');
const B=await dev();await B.entra('ana');await eq('outro aparelho',B,'kaio,smg,Ana,Kaio');
await B.evaluate(()=>{document.getElementById('hubEdit').click();document.querySelector('#sexPick [data-s=f]').click();document.getElementById('city').value='Olinda';document.getElementById('bSaveAcc').click()});await B.usa('maya');for(let i=0;i<60&&users.ana.user_metadata.nh_char!=='maya';i++)await B.waitForTimeout(250);
await A.abre();await A.waitForTimeout(800);await eq('primeiro aparelho recebe a troca do outro',A,'maya,smg,Ana,Maya,f,Olinda');
const n=puts;await A.evaluate(()=>NHW.refresh());await A.waitForTimeout(900);ok('não grava sem mudança',puts===n);
await A.sai();await A.entra('beto');await eq('outra conta não herda',A,'luna,');ok('beto sem personagem da ana',!users.beto.user_metadata.nh_char,JSON.stringify(users.beto.user_metadata));await A.usa('atlas','rifle');await A.sai();await A.entra('ana');await eq('volta para ana',A,'maya,smg,Ana');
await A.sai();await A.entra('beto');await eq('volta para beto',A,'atlas,rifle,Beto');
await A.sai();await A.usa('raven');await A.entra('beto');await A.waitForTimeout(800);await eq('troca feita fora da conta vale ao voltar',A,'raven,rifle');ok('e sobe',users.beto.user_metadata.nh_char==='raven');
fail=true;await A.usa('kaio');await A.waitForTimeout(900);await A.abre();await eq('sem servidor mantém local',A,'kaio');fail=false;await A.abre();await A.waitForTimeout(800);ok('grava quando volta',users.beto.user_metadata.nh_char==='kaio');
mk('caio','Caio');const C=await dev();await C.evaluate(()=>{localStorage.mr_profile=JSON.stringify({name:'Caio',uid:'caio',char:'raven',color:'#e53935',tag:'1',stats:{}});localStorage.mr_wp='sniper'});await C.abre();await C.entra('caio');await C.waitForTimeout(800);ok('conta antiga sobe a escolha',users.caio.user_metadata.nh_char==='raven'&&users.caio.user_metadata.nh_wp==='sniper',JSON.stringify(users.caio.user_metadata));
ok('sem erro de página',![...A.errs,...B.errs,...C.errs].length,[...A.errs,...B.errs,...C.errs]);
}
if(parte!=='escolhas'){// foto, botões, sensibilidade e números
mk('duda','Duda');const perfil=(k)=>({name:'Duda',uid:'duda',color:'#e53935',tag:'1',photo:'data:image/jpeg;base64,QUJD',stats:{games:k,wins:1,kills:5,deaths:0,shots:9,hits:3}});
const le=p=>p.evaluate(()=>{const x=JSON.parse(localStorage.mr_profile);return{...x.stats,foto:x.photo||'',ctl:localStorage.nh_controls_v1||'',sens:JSON.parse(localStorage.nh_sensitivity_v1||'{}').look||0}});
const ate=async(n,f)=>{let v;for(let i=0;i<60;i++){v=await f();if(v)break;await new Promise(r=>setTimeout(r,250))}ok(n,v,JSON.stringify(cfg.duda))};
const D=await dev();await D.evaluate(x=>{localStorage.mr_profile=JSON.stringify(x);localStorage.nh_sensitivity_v1='{"look":150}';localStorage.nh_controls_v1='{"arena-landscape":{"bFire":{"size":120,"opacity":100,"x":50,"y":50}}}'},perfil(4));await D.abre();await D.entra('duda');
await ate('sobe números e ajustes que já existiam',()=>cfg.duda?.stats.games===4&&cfg.duda.sens_p?.look===150&&cfg.duda.ctl_p);ok('foto antiga não sobe sozinha',!cfg.duda.photo);
await D.evaluate(()=>{document.getElementById('hubEdit').click();document.getElementById('bSaveAcc').click()});await ate('foto sobe ao salvar o perfil',()=>cfg.duda.photo);await D.sai();
const E2=await dev();await E2.evaluate(x=>{delete x.photo;localStorage.mr_profile=JSON.stringify(x)},perfil(2));await E2.abre();some=true;await E2.entra('duda');
await ate('outro aparelho recebe tudo e soma os números',async()=>{const v=await le(E2);return v.games===6&&v.kills===10&&v.foto&&v.sens===150&&v.ctl.includes('120')});
await E2.evaluate(()=>NHW.refresh());await E2.waitForTimeout(700);await E2.evaluate(()=>NHW.refresh());await E2.waitForTimeout(700);ok('resposta perdida não soma duas vezes',cfg.duda.stats.games===6,JSON.stringify(cfg.duda.stats));
semTabela=true;mk('eva','Eva');const F=await dev();await F.entra('eva');await F.usa('raven');await F.waitForTimeout(900);ok('sem a tabela o resto funciona',users.eva.user_metadata.nh_char==='raven');ok('sem erro de página 2',![...D.errs,...E2.errs,...F.errs].length,[...D.errs,...E2.errs,...F.errs]);
}console.log('falhas',bad);await b.close();s.close();process.exit(bad?1:0)})().catch(e=>{console.log('PAROU',e);process.exit(1)});
