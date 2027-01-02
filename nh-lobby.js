/* Presentation only: existing licensed game assets, no combat, network or payment changes. */
const api = window.NHLobbyBridge;
const $ = id => document.getElementById(id);
import { createHero } from './lobby-hero.js?v=3';
import { createGear } from './nh-gear.js?v=3';
import * as LOOK from './look.js?v=2';
import * as SHOP from './personagens.js?v=1';
import { clone } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';
const menu = $('menu'), modes = $('quickModeDlg'), art = menu.querySelector('.art');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let studio, engine, frame=0;
function summary(){const d=dressed(),c=d?.persona&&SHOP.info(d.key)||api.characters().find(x=>x.key===api.character()),w=api.weapons().find(x=>x.key===api.weapon());$('nhOperatorName').textContent=c?.name||'';$('nhOperatorGun').textContent=w?.name||'';art.setAttribute('aria-label',c?'Operador equipado: '+c.name:'Operador');}
const base = new URL('./models/', import.meta.url);
const hero = $('nhOperatorCanvas');
let libs;
function libraries(){return libs ||= Promise.all([import('three'),import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js'),import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js'),import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js')]);}
async function createStudio(){const [T,{GLTFLoader},{MeshoptDecoder},{RoomEnvironment}]=await libraries();const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;const pm=new T.PMREMGenerator(renderer),env=new RoomEnvironment(),environment=pm.fromScene(env,.04).texture;env.dispose();pm.dispose();const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);const weaponLoader=new GLTFLoader();weaponLoader.setMeshoptDecoder(MeshoptDecoder);weaponLoader.register(parser=>{parser.textureLoader=new T.TextureLoader(weaponLoader.manager);return {name:'NHCompatibleImageLoader'}});return {renderer,environment,loader,weaponLoader,files:new Map()};}
function getStudio(){return engine ||= createStudio().then(s=>studio=s);}
// arquivo do personagem, lido uma vez: a prévia usa g.scene e o lobby usa a cópia limpa g.rest
// chave de look (look.js): o corpo da NH Store com a roupa salva, no lugar do operador
const dressed=()=>badLook===LOOK.current()?.key?null:LOOK.current();let badLook;
async function character(key){const s=await getStudio();if(!s.files.has(key)&&key.startsWith('look|')){const p=SHOP.info(key),look=p?LOOK.persona(key.split('|')[2],p.body):LOOK.current();if(look?.key!==key)throw Error('look trocado');s.files.set(key,LOOK.dress(look,{walk:true}).then(b=>({scene:b.scene,rest:clone(b.scene),animations:b.clips})).catch(e=>{s.files.delete(key);throw e}))}if(!s.files.has(key)){const ch=api.characters().find(c=>c.key===key);s.files.set(key,s.loader.loadAsync(new URL('chars/'+ch.file+'.glb',base).href).then(g=>{g.rest=clone(g.scene);return g}).catch(e=>{s.files.delete(key);throw e}))}return s.files.get(key)}
let last=0,stage,shown='',asked='',slowT=0;
const portrait=matchMedia('(max-aspect-ratio:1/1)');
function active(){return !document.hidden&&!window.nhIntroActive&&menu.classList.contains('on')&&!modes.open}
function tick(now){frame=0;if(gear.open||!active()||!shown)return;if(now-last>=31){last=now;stage.frame(hero,now/1000,reduced.matches,portrait.matches)}if(!reduced.matches)frame=requestAnimationFrame(tick)}
function wake(){if(!frame)frame=requestAnimationFrame(tick)}
function getStage(){return stage?Promise.resolve(stage):getStudio().then(s=>stage||=createHero({renderer:s.renderer,loader:s.loader,base,environment:s.environment,gltf:character}))}
// alternativa parada: só quando o modelo 3D falha ou demora
function fallback(on){const im=$('nhOperatorFallback'),ch=api.characters().find(c=>c.key===api.character());clearTimeout(slowT);if(on&&ch)im.src='assets/cards/'+ch.file+'_s.webp';im.hidden=!on}
function thumb(url){$('nhGunThumb').hidden=!url;$('nhGunIcon').hidden=!!url;if(url)$('nhGunThumb').src=url;else $('nhGunIcon').innerHTML=api.icon(api.weapon())}
function refreshHero(){
  if(!active()||gear.open)return;summary();last=0;
  LOOK.own();const look=dressed(),char=look?look.key:api.character(),gun=api.weapon(),skin=api.skin(),id=[api.character(),gun,skin,look?look.key:''].join('\n');
  if(id===shown){wake();return}
  if(id===asked)return;asked=id;thumb('');if(!shown&&!look){clearTimeout(slowT);slowT=setTimeout(()=>{if(!shown)fallback(true)},3500)}
  getStage().then(s=>s.set(char,gun,skin,()=>asked!==id)).then(r=>{if(!r||asked!==id)return;shown=id;asked='';thumb(r.thumb);fallback(false);art.classList.add('nh-stage-ready');wake()})
    .catch(e=>{console.warn('operador do lobby',e);if(asked!==id)return;asked='';shown='';if(look){badLook=look.key;refreshHero();return}art.classList.remove('nh-stage-ready');fallback(true)});
}
// telas de resultado (result-stage.js): só quando o operador em uso já está carregado aqui; nunca baixa nada
window.NHFigure={ready:file=>!!stage&&!!shown&&!asked&&api.characters().find(c=>c.key===shown.split('\n')[0])?.file===file,dressed:()=>!!shown&&!!shown.split('\n')[3],draw:(g,o)=>stage.figure(g,o)};
LOOK.onChange(()=>{refreshHero()});addEventListener('nhw',()=>{SHOP.refresh();LOOK.own().then(()=>refreshHero())});addEventListener('pageshow',e=>{if(e.persisted)LOOK.own(true)});
const gear=createGear({api,shop:SHOP,look:dressed,getStudio,character,drop:key=>studio?.files.delete(key),base,reduced,onClose:refreshHero});
$('nhArsenalBtn').onclick=()=>gear.show('weapon');$('nhOperatorTag').onclick=()=>gear.show('character');
// quem a City mostra em "Meu operador"
window.NHPersona=()=>{const d=dressed();return d?.persona?`p|${d.persona}|${d.body}`:null};
new MutationObserver(refreshHero).observe(menu,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshHero()});document.addEventListener('nh:intro-done',refreshHero);addEventListener('nhskin',refreshHero);modes.addEventListener('close',refreshHero);for(const e of ['resize','orientationchange'])addEventListener(e,()=>{if(active()&&shown)wake()});reduced.addEventListener('change',refreshHero);refreshHero();
