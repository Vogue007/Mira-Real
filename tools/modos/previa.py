"""Monta a prévia de "Escolha como jogar" e "Indique e ganhe" em um arquivo só: telas de verdade, servidor de mentira (simulador.js).
Uso: python3 tools/modos/previa.py SAIDA.html"""
import base64, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parents[2]; rd = lambda f: (R / f).read_text('utf8')
MIME = {'ttf': 'font/ttf', 'png': 'image/png', 'webp': 'image/webp', 'jpg': 'image/jpeg'}
uri = lambda f: f"data:{MIME[f.rsplit('.', 1)[1]]};base64," + base64.b64encode((R / f).read_bytes()).decode()
def cut(s, a, b): i = s.index(a); return s[i:s.index(b, i)]
html = rd('index.html'); base = re.search(r'(@font-face\{font-family:DM;src.*?)\n</style>', html, re.S)[1]
css = '\n'.join(l for l in base.split('\n') if 'assets/' not in l or '@font-face' in l) + rd('nh-screens.css') + rd('nh-modes.css') + rd('affiliate.css')
ART = {k: f'assets/modos/{k}.webp' for k in ['vale', 'morro', 'industrial', 'm-vale', 'm-morro', 'm-industrial']}
LOGO = 'assets/logo.png'
# cada imagem entra uma vez só: no CSS vira variável, no HTML e no JS vem de ART
names = sorted({m for m in re.findall(r'assets/[\w/.-]+\.(?:ttf|png|webp|jpg)', css + cut(html, '<dialog id="quickModeDlg"', '<dialog id="camDlg"'))} | set(ART.values()))
css = re.sub(r'url\((assets/[\w/.-]+\.(?:webp|png|jpg))\)', lambda m: f"var(--a{names.index(m[1])})", css); css = re.sub(r'assets/[\w/.-]+\.ttf', lambda m: uri(m[0]), css)
js = lambda t: '<script>' + t.replace('</script', '<\\/script') + '</script>'
dlg = re.sub(r'src="(assets/[^"]+)"', r'data-a="\1"', cut(html, '<dialog id="quickModeDlg"', '<dialog id="camDlg"')).replace(' loading="lazy"', '')
modes = cut(html, "const quickModeDlg=$('quickModeDlg')", "$('qmPublic').onclick=").replace('const VALE=!!(window.NH_CONFIG&&NH_CONFIG.arenasValendo)', 'const VALE=true')
modes = modes.replace('src=`assets/modos/${m[0]}.webp`', 'src=ART[`assets/modos/${m[0]}.webp`]').replace('<img src="assets/modos/m-${k}.webp"', '<img src="${ART[`assets/modos/m-${k}.webp`]}"')
aff = rd('affiliate.js').replace('export function open', 'function open').replace("css.href = 'affiliate.css?v=3'; document.head.append(css)", 'css.remove()').replace('<img src="assets/logo.png"', "<img src=\"' + ART['assets/logo.png'] + '\"")
aff = aff.replace('/^(www\\.)?neewhonor\\.com$/.test(location.hostname)', 'true') # a prévia mostra o endereço do jogo
assert "true ? 'https://neewhonor.com/'" in aff
assert 'assets/' not in aff.replace("ART['assets/logo.png']", '')
boot = '''const say=t=>{const p=document.createElement('p');p.textContent=t;qmOpenPop('Prévia',p)};
window.NHW={user:{},info:{real_money:true},aff:AFSIM.aff};Object.assign(NHG,{show(id){document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('on',s.id===id))},openModes:()=>openQuickModes(true),openWallet:()=>say('No jogo, abre a verificação na carteira.'),nhToast:t=>{$('nhToast').textContent=t;clearTimeout(NHG.t);NHG.t=setTimeout(()=>$('nhToast').textContent='',3000)},needAcc:()=>{say('No jogo, abre a tela de entrar na conta.');return true}});
for(const i of ['qmReal','qmFilas','qmReferGo'])$(i).hidden=false;$('qmRefer').style.display='none';$('qmReal').textContent='Escolher desafio';document.querySelector('.qmPane[data-m=qmReal] p').textContent='Escolha o valor, o mapa e chame seu time: de 1x1 a 5x5.';document.querySelector('.qmPane[data-m=qmReal] .qmInfo span').textContent='De 1x1 a 5x5 · Conta verificada 18+';document.querySelector('.qmPane[data-m=qmRefer] p').textContent='Convide amigos e acompanhe suas comissões em NC.';
$('qmPublic').onclick=()=>say('No jogo, abre o Treino Online já com '+qmMap()[1]+' marcado. Nenhum NC é usado.');$('qmReal').onclick=()=>say('No jogo, abre o Desafio com NC: valor, mapa, times e convite, como hoje.');$('qmFilas').onclick=()=>say('No jogo, abre as arenas Bronze, Elite e Lendária, com o custo que o servidor informa.');$('qmCamera').onclick=()=>say('No jogo, abre a tela da câmera: treino sozinho ou com amigos. A câmera só é pedida depois.');
$('qmReferGo').onclick=()=>{closeQuickModes();AFF.open()};$('bQuick').onclick=()=>openQuickModes();
$('pvB').onclick=()=>$('pv').showModal();$('pv').onclick=e=>{const b=e.target.closest('button');if(!b)return;$('pv').close();const d=b.dataset;if(d.u)AFSIM.set(d.u);if(d.u&&d.f)AFSIM.toFriday();if(d.down)AFSIM.down=true;if(d.u||d.down){if(quickModeDlg.open)closeQuickModes();AFF.open()}};
NHG.show('menu');openQuickModes();'''
pv = '''<div class="screen nh" id="menu"><div class="pvL"><img data-a="assets/logo.png" alt="" width="70"><p>Aqui fica o lobby do jogo</p><button class="gold" id="bQuick" type="button">Jogar agora</button></div></div><div id="game"></div><button id="pvB" type="button" class="notr">Dados fictícios</button>
<dialog id="pv" class="notr"><p>Nada aqui movimenta NC. Veja o painel de indicações como:</p><div><button data-u="loja">Com loja e gastos (1,40 NC)</button><button data-u="loja" data-f="1">O mesmo, em uma sexta-feira</button><button data-u="hoje">Como o jogo oficial está hoje</button><button data-u="nova">Conta sem indicados</button><button data-u="kyc">Conta sem verificação</button><button data-u="longa">Extrato longo</button><button data-u="sair">Sessão terminada</button><button data-down="1">Servidor fora do ar</button></div><button style="width:100%">Fechar</button></dialog>'''
style = '''html,body{margin:0;height:100%;background:#070c13}.screen.nh.on{display:block!important}.screen{position:fixed;inset:0;display:none;overflow:auto}.nh .pvL{min-height:100dvh;display:grid;place-content:center;justify-items:center;gap:16px}#nhToast:not(:empty){position:fixed;z-index:9;left:50%;bottom:24px;transform:translateX(-50%);padding:12px 18px;border-radius:10px;background:#eef3ff;color:#111;font:700 15px DM}
#pvB{position:fixed;z-index:8;left:0;bottom:0;min-height:30px;padding:4px 10px;border:1px solid #62e7ff88;border-radius:0 8px 0 0;background:#08202c;color:#9df0ff;font:700 12px DM}#pv,#langDlg{border:1px solid #ffffff33;border-radius:8px;background:#101822;color:#fff;font:15px DM;width:min(92vw,620px);box-sizing:border-box}#pv::backdrop{background:#02060dd9}#pv div{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}#pv button,#langDlg button{min-height:44px;border:1px solid #3c485b;border-radius:5px;background:#1d2939;color:#fff;font:700 14px DM}#pv p{margin:0;color:#b3c0d2}'''
import json
art = {n: uri(n) for n in names if not n.endswith('.ttf')}; art.setdefault(LOGO, uri(LOGO))
out = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Modos de jogo NeewHonor (prévia)</title><meta name="claude:search" content="Prévia das telas Escolha como jogar e Indique e ganhe do jogo NeewHonor, com dados fictícios: cinco modos, troca de mapa do treino, QR Code, comissões e extrato."><style>' + css + style + '</style></head><body>' + pv + '<div class="nh" id="nhLayer">' + dlg + '<div id="nhToast" role="status"></div></div>'
out += js('const ART=' + json.dumps(art) + ',ARTN=' + json.dumps(names) + ";ARTN.forEach((n,i)=>ART[n]&&document.documentElement.style.setProperty('--a'+i,'url('+ART[n]+')'));document.querySelectorAll('[data-a]').forEach(i=>i.src=ART[i.dataset.a]);const $=i=>document.getElementById(i);window.NHG={};window.NH_CONFIG={afiliados:true};try{localStorage.getItem('nh_lang')||localStorage.setItem('nh_lang','pt')}catch(e){}")
out += js(rd('i18n.js')) + js(rd('assets/vendor/qrcode.js')) + js(rd('tools/modos/simulador.js')) + js('const AFF=(()=>{' + aff + '\nreturn{open}})();') + js(modes) + js(boot) + '</body></html>'
pathlib.Path(sys.argv[1]).write_text(out, 'utf8'); print(len(out) // 1024, 'KB')
