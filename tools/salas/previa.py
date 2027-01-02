"""Monta a prévia das telas das salas: o jogo de verdade, com carteira e servidores de mentira (simulador.js). Nada sai da página.
Uso: python3 tools/salas/previa.py PASTA   (gera index.html e os arquivos ao lado)"""
import pathlib, re, shutil, sys
R = pathlib.Path(__file__).resolve().parents[2]; out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
html = (R / 'index.html').read_text('utf8'); sim = (R / 'tools/salas/simulador.js').read_text('utf8')
WALLET = "const b={configured:true,ready:true,user:{id:'eu',email:'t@example.test'},contact:{country:'BR',city:'x',phone:'1'},info:{balance:1.8,promo:0,real_money:true,nick:'Você'},balance:()=>SIM.nc,promo:()=>0,token:async()=>'t',roomMine:async()=>[],refresh:async()=>b.info,prices:async()=>({})};window.NHW=new Proxy(b,{get:(o,k)=>k in o?o[k]:async()=>null});dispatchEvent(new Event('nhw'));"
FIRST = "try{localStorage.setItem('mr_profile',JSON.stringify({name:'Você',uid:'eu',char:'luna',color:'#e53935'}));sessionStorage.setItem('nh_intro','1');localStorage.getItem('nh_lang')||localStorage.setItem('nh_lang','pt')}catch(e){}"
(out / 'config.js').write_text("window.NH_CONFIG={supabaseUrl:'x',supabaseAnonKey:'x',testArena:'ws://sim/treino',arenasValendo:'ws://sim/arenas',salasReal:'ws://sim/salas',afiliados:true}")
(out / 'wallet.js').write_text(WALLET, 'utf8'); (out / 'lobby-hero.js').write_text('export {};') # sem personagem 3D no lobby da prévia
LAST = '''<style>#pvB{min-height:0!important;width:auto!important;margin:0!important;line-height:1.3!important;position:fixed;z-index:99;left:0;bottom:0;padding:2px 8px!important;border:1px solid #62e7ff88;border-radius:0 8px 0 0;background:#08202c;color:#9df0ff;font:700 11px DM,sans-serif}#pv{border:1px solid #ffffff33;border-radius:8px;background:#101822;color:#fff;font:15px DM,sans-serif;width:min(92vw,560px);box-sizing:border-box}#pv::backdrop{background:#02060dd9}#pv p{margin:0 0 10px}#pv div{display:grid;grid-template-columns:1fr 1fr;gap:8px}#pv button{min-height:44px;border:1px solid #3c485b;border-radius:6px;background:#1b2635;color:#fff;font:700 14px DM,sans-serif}#pvT{position:fixed;z-index:99;left:50%;bottom:20px;transform:translateX(-50%);max-width:88vw;padding:12px 18px;border:0;border-radius:10px;background:#eef3ff;color:#111;font:700 15px DM,sans-serif;margin:0;inset-block-start:auto}</style>
<dialog id="pv" class="notr"><p>Dados fictícios: nada aqui movimenta NC. Veja as telas com:</p><div><button data-nc="1.8">Saldo de 1,80 NC</button><button data-nc="250">Saldo de 250 NC</button><button data-max="1">Arena de treino cheia</button><button data-cut="1">Sem internet por 6 segundos</button></div></dialog><div id="pvT" class="notr" popover="manual"></div>
<script>(()=>{const q=i=>document.getElementById(i),say=t=>{const p=q('pvT');p.textContent=t;try{p.hidePopover();p.showPopover()}catch(e){}clearTimeout(say.t);say.t=setTimeout(()=>{try{p.hidePopover()}catch(e){}},3800)};SIM.note=say;SIM.nc=25;
addEventListener('load',()=>setTimeout(()=>{window.openWallet=NHG.openWallet=()=>say('No jogo, aqui abre a sua carteira.');q('cmTrain').onclick=()=>say('No jogo, aqui começa o treino e o celular pede a câmera.');openQuickModes()},300));
// o botão acompanha a janela aberta, para continuar tocável
const b=document.createElement('button');b.id='pvB';b.type='button';b.className='notr';b.textContent='Dados fictícios';b.onclick=()=>q('pv').showModal();const put=()=>{const t=[...document.querySelectorAll('dialog[open]')].filter(d=>d.id!=='pv').pop()||document.body;if(b.parentNode!==t)t.append(b)};put();new MutationObserver(put).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
q('pv').onclick=e=>{const d=e.target.closest('button')?.dataset;if(!d)return;q('pv').close();if(d.nc)SIM.balance(+d.nc);if(d.max)SIM.maxed=!SIM.maxed;if(d.cut){SIM.cut(true);setTimeout(()=>SIM.cut(false),6000)}}})()</script>'''
html = re.sub(r'<title>.*?</title>', '<title>Telas das salas NeewHonor (prévia)</title><meta name="claude:search" content="Prévia das telas de salas do jogo NeewHonor com dados fictícios: câmera do celular, desafio privado (criar sala, meu time, regras), treino online e arenas públicas. A pessoa navega pelas telas sem movimentar saldo.">', html, count=1, flags=re.S)
assert "if('serviceWorker' in navigator&&" in html; html = html.replace("if('serviceWorker' in navigator&&", 'if(false&&') # a prévia não instala nada
html = html.replace('<head>', '<head><script>' + FIRST + sim + '</script>', 1); i = html.rindex('</body>'); html = html[:i] + LAST + html[i:]
(out / 'index.html').write_text(html, 'utf8')
mine = {'config.js', 'wallet.js', 'lobby-hero.js', 'sw.js'}
text = html
for f in [*R.glob('*.js'), *R.glob('*.css')]:
    if f.name not in mine: shutil.copy(f, out / f.name); text += f.read_text('utf8')
for n in ['assets/intro-panoramica.jpg', 'icons/icon-192.png']: (out / n).parent.mkdir(parents=True, exist_ok=True); shutil.copy(R / n, out / n)
(out / 'assets/vendor').mkdir(parents=True, exist_ok=True); shutil.copy(R / 'assets/vendor/qrcode.js', out / 'assets/vendor/qrcode.js')
# imagens e letras citadas pelas telas; modelos 3D, sons e vídeos ficam de fora
for n in sorted({m for m in re.findall(r'assets/[\w/.-]+\.(?:ttf|woff2|webp|png|jpg)', text)} | {f'assets/modos/{k}{m}.webp' for k in ['', 'm-'] for m in ['vale', 'morro', 'industrial']} | {f'assets/salas/{m}.webp' for m in ['vale', 'morro', 'industrial', 'amigos']}):
    if (R / n).is_file(): (out / n).parent.mkdir(parents=True, exist_ok=True); shutil.copy(R / n, out / n)
fs = [f for f in out.rglob('*') if f.is_file()]; print(len(fs), 'arquivos', sum(f.stat().st_size for f in fs) // 1024, 'KB')
