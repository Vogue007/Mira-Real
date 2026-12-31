/* Presentation only: existing licensed game assets, no combat, network or payment changes. */
const api = window.NHLobbyBridge;
const $ = id => document.getElementById(id);
import { createHero } from './lobby-hero.js?v=2';
import { clone } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';
const menu = $('menu'), dialog = $('nhInspect'), modes = $('quickModeDlg'), art = menu.querySelector('.art');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const files = {pistol:'pistol.glb?v=2',rifle:'arms_m4.glb',sniper:'rifle.glb',mpistol:'mpistol.glb',smg:'smg.glb',carbine:'carbine.glb'};
let mode = 'character', picked = '', studio, engine, epoch=0, frame=0, angle=0, pitch=0, drag=null;
function controls(on){$('nhGestureHint').hidden=!on}
function summary(){const c=api.characters().find(x=>x.key===api.character()),w=api.weapons().find(x=>x.key===api.weapon());$('nhOperatorName').textContent=c?.name||'';$('nhOperatorGun').textContent=w?.name||'';art.setAttribute('aria-label',c?'Operador equipado: '+c.name:'Operador');}
const base = new URL('./models/', import.meta.url);
const view = $('nhInspectCanvas'), hero = $('nhOperatorCanvas');
let libs;
function libraries(){return libs ||= Promise.all([import('three'),import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js'),import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js'),import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js')]);}
async function createStudio(){const [T,{GLTFLoader},{MeshoptDecoder},{RoomEnvironment}]=await libraries();const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;const scene=new T.Scene(),pm=new T.PMREMGenerator(renderer),env=new RoomEnvironment();scene.environment=pm.fromScene(env,.04).texture;env.dispose();pm.dispose();scene.add(new T.HemisphereLight(0xdfe8ff,0x3a3226,.9));for(const [color,power,x,y,z] of [[0xffffff,1.6,.5,1.2,.6],[0xffffff,.45,-3,2,-2]]){const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l)}const camera=new T.PerspectiveCamera(33,1,.05,30);const weaponCamera=new T.OrthographicCamera(-1,1,1,-1,.01,30);const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);const weaponLoader=new GLTFLoader();weaponLoader.setMeshoptDecoder(MeshoptDecoder);weaponLoader.register(parser=>{parser.textureLoader=new T.TextureLoader(weaponLoader.manager);return {name:'NHCompatibleImageLoader'}});return {T,renderer,scene,camera,weaponCamera,loader,weaponLoader,items:new Map(),files:new Map()};}
function getStudio(){return engine ||= createStudio().then(s=>studio=s);}
function prepareCharacter(T,m,animations,key){
  const name=c=>c.name.toLowerCase().replace(/[^a-z0-9]+/g,'_');
  const walk=((key==='luna'||key==='maya')&&animations.find(c=>name(c)==='walking_woman'))||animations.find(c=>/^(walking|walk)(_|$)/.test(name(c))&&!/crouch|back|left|right|turn|side/.test(name(c)))||
    animations.find(c=>/(^|_)walk(ing)?(_|$)/.test(name(c))&&!/crouch|back|left|right|turn|side|prone/.test(name(c)));
  const idle=animations.find(c=>/(^|_)(idle|breathing)(_|$)/.test(name(c))&&!/crouch|prone|squat|combat/.test(name(c)));
  if(!walk&&!idle)return {};
  const inPlace=clip=>{if(!clip)return null;const c=clip.clone();let start=Infinity;
    for(const t of c.tracks)if(t.times.length)start=Math.min(start,t.times[0]);
    for(const t of c.tracks){
      if(Number.isFinite(start)&&start>0)for(let i=0;i<t.times.length;i++)t.times[i]-=start;
      if(/(hips|pelvis|root)\.position$/i.test(t.name)&&t.getValueSize()===3){const v=t.values;for(let i=3;i<v.length;i+=3){v[i]=v[0];v[i+2]=v[2]}}
    }c.resetDuration();return c;
  };
  return {mixer:new T.AnimationMixer(m),walk:inPlace(walk),idle:inPlace(idle),current:null};
}
function animateCharacter(item,walking,dt,speed=1){
  if(!item.mixer)return;
  const clip=reduced.matches?null:(walking?item.walk||item.idle:item.idle);
  if(item.current!==clip){item.mixer.stopAllAction();item.current=clip;if(clip)item.mixer.clipAction(clip).reset().play();}
  if(clip)item.mixer.update(dt*speed);
}
async function showroomWeapon(s,path){
  const folder=new URL('showroom/',base);
  if(path==='carbine.glb'){
    try{
      const names=[0,1,2].map(n=>'carbine.part'+n+'.glb');
      const chunks=await Promise.all(names.map(async name=>{
        const res=await fetch(new URL(name,folder));if(!res.ok)throw Error('Showroom segment unavailable');
        return new Uint8Array(await res.arrayBuffer());
      }));
      const expected=[9000000,9000000,8401740];
      if(chunks.some((c,i)=>c.byteLength!==expected[i]))throw Error('Invalid showroom segment');
      const bytes=new Uint8Array(expected.reduce((a,b)=>a+b,0));let offset=0;
      for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
      return await s.weaponLoader.parseAsync(bytes.buffer,folder.href);
    }catch(e){/* Preview deployments may have a single complete file instead. */}
  }
  return s.weaponLoader.loadAsync(new URL(path,folder).href).catch(()=>s.weaponLoader.loadAsync(new URL(path,base).href));
}
// arquivo do personagem, lido uma vez: a prévia usa g.scene e o lobby usa a cópia limpa g.rest
async function character(key){const s=await getStudio();if(!s.files.has(key)){const ch=api.characters().find(c=>c.key===key);s.files.set(key,s.loader.loadAsync(new URL('chars/'+ch.file+'.glb',base).href).then(g=>{g.rest=clone(g.scene);return g}).catch(e=>{s.files.delete(key);throw e}))}return s.files.get(key)}
async function load(kind,key){const s=await getStudio(),id=kind+':'+key;if(s.items.has(id))return s.items.get(id);const source=kind==='weapon'?showroomWeapon(s,files[key]):character(key);const promise=source.then(g=>{const {T}=s,m=g.scene;if(kind==='weapon'&&key==='rifle'){const remove=[];m.traverse(o=>{if(o.isSkinnedMesh||o.name==='Mag2')remove.push(o)});remove.forEach(o=>o.removeFromParent());m.rotation.y=-Math.PI/2}m.updateMatrixWorld(true);const box=new T.Box3().setFromObject(m),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());if(!Number.isFinite(size.length())||size.length()<.001)throw Error('Modelo vazio');const inner=new T.Group();inner.add(m);inner.position.copy(center).multiplyScalar(-1);const root=new T.Group();root.add(inner);const norm=(kind==='character'?1.8:1.5)/Math.max(size.x,size.y,size.z);root.scale.setScalar(norm);const bounds=size.clone().multiplyScalar(norm);root.visible=false;s.scene.add(root);const movement=kind==='character'?prepareCharacter(T,m,g.animations,key):{};return {root,bounds,...movement};});s.items.set(id,promise);try{return await promise}catch(e){s.items.delete(id);throw e}}
function draw(canvas,item,kind,yaw,time,dt,tilt=0,walking=false){if(!studio||!canvas.clientWidth||!canvas.clientHeight)return;const {renderer,scene}=studio;const w=Math.round(canvas.clientWidth*Math.min(devicePixelRatio,1.5)),h=Math.round(canvas.clientHeight*Math.min(devicePixelRatio,1.5));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}renderer.setSize(w,h,false);const aspect=w/h;let camera=studio.camera;if(kind==='weapon'){camera=studio.weaponCamera;const radius=Math.hypot(item.bounds.x,item.bounds.z)/2,vertical=item.bounds.y/2+radius*Math.sin(.28);const half=Math.max(radius/aspect,vertical)*1.045;camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.position.set(0,0,4)}else{camera.aspect=aspect;const f=Math.tan(camera.fov*Math.PI/360),distance=Math.max(1.05/f,1.05/(f*aspect));camera.position.set(0,.06,distance)}camera.lookAt(0,0,0);camera.updateProjectionMatrix();scene.traverse(o=>{if(o.parent===scene&&o.isGroup)o.visible=false});item.root.visible=true;item.root.rotation.set(tilt,yaw,0,'YXZ');item.root.position.y=kind==='character'&&!reduced.matches&&!item.walk?Math.sin(time*1.5)*.009:0;if(kind==='character')animateCharacter(item,walking,dt);renderer.render(scene,camera);const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);ctx.drawImage(renderer.domElement,0,0,w,h);item.root.visible=false;}
let inspectItem,last=0,stage,shown='',asked='',slowT=0;
const portrait=matchMedia('(max-aspect-ratio:1/1)');
function active(){return !document.hidden&&!window.nhIntroActive&&menu.classList.contains('on')&&!modes.open}
function tick(now){frame=0;if(document.hidden||(!active()&&!dialog.open))return;const dt=Math.min(.05,(now-last)/1000||0),hall=!dialog.open&&active()&&shown;if(now-last>=31){last=now;if(dialog.open&&inspectItem)draw(view,inspectItem,mode,angle,now/1000,dt,pitch,mode==='character');else if(hall)stage.frame(hero,now/1000,reduced.matches,portrait.matches)}if((dialog.open&&inspectItem)||(hall&&!reduced.matches))frame=requestAnimationFrame(tick)}
function wake(){if(!frame)frame=requestAnimationFrame(tick)}
function getStage(){return stage?Promise.resolve(stage):getStudio().then(s=>stage||=createHero({renderer:s.renderer,loader:s.loader,base,environment:s.scene.environment,gltf:character}))}
// alternativa parada: só quando o modelo 3D falha ou demora
function fallback(on){const im=$('nhOperatorFallback'),ch=api.characters().find(c=>c.key===api.character());clearTimeout(slowT);if(on&&ch)im.src='assets/cards/'+ch.file+'_s.webp';im.hidden=!on}
function thumb(url){$('nhGunThumb').hidden=!url;$('nhGunIcon').hidden=!!url;if(url)$('nhGunThumb').src=url;else $('nhGunIcon').innerHTML=api.icon(api.weapon())}
function refreshHero(){
  if(!active()||dialog.open)return;summary();last=0;
  const char=api.character(),gun=api.weapon(),skin=api.skin(),id=[char,gun,skin].join('|');
  if(id===shown){wake();return}
  if(id===asked)return;asked=id;thumb('');if(!shown){clearTimeout(slowT);slowT=setTimeout(()=>{if(!shown)fallback(true)},3500)}
  getStage().then(s=>s.set(char,gun,skin,()=>asked!==id)).then(r=>{if(!r||asked!==id)return;shown=id;asked='';thumb(r.thumb);fallback(false);art.classList.add('nh-stage-ready');wake()})
    .catch(e=>{console.warn('operador do lobby',e);if(asked!==id)return;asked='';shown='';art.classList.remove('nh-stage-ready');fallback(true)});
}
function describe(){const list=mode==='character'?api.characters():api.weapons();const item=list.find(x=>x.key===picked);$('nhInspectTitle').textContent=item.name;$('nhInspectDetail').textContent=item.detail||'';$('nhChoices').replaceChildren(...list.map(x=>{const b=document.createElement('button');b.type='button';b.textContent=x.name;b.setAttribute('aria-pressed',String(x.key===picked));b.dataset.equipped=String(x.key===(mode==='character'?api.character():api.weapon()));b.addEventListener('click',()=>select(x.key));return b}));const equipped=(mode==='character'?api.character():api.weapon())===picked;$('nhEquip').textContent=equipped?'Equipado':'Equipar';$('nhEquip').disabled=equipped||mode==='character'&&!api.hasProfile();$('nhEquipStatus').textContent=mode==='character'&&!api.hasProfile()?'Crie seu perfil para salvar o personagem.':equipped?'Este é o equipado agora.':'Você está só vendo. Toque em Equipar para usar.';$('nhSkins').hidden=mode!=='weapon';}
function select(key){picked=key;angle=0;pitch=0;inspectItem=null;const token=++epoch;controls(false);describe();$('nhViewStatus').textContent='Carregando modelo 3D…';const ctx=view.getContext('2d');ctx.clearRect(0,0,view.width,view.height);const image=$('nhModelFallback'),ch=api.characters().find(c=>c.key===key);image.hidden=mode!=='character';if(mode==='character')image.src='assets/chars/'+ch.file+'.webp';const fallback=$('nhWeaponFallback');fallback.hidden=mode!=='weapon';fallback.innerHTML=mode==='weapon'?api.icon(key):'';load(mode,key).then(item=>{if(epoch!==token||!dialog.open)return;inspectItem=item;image.hidden=true;fallback.hidden=true;view.classList.remove('nh-model-reveal');if(!reduced.matches){void view.offsetWidth;view.classList.add('nh-model-reveal')}controls(true);$('nhViewStatus').textContent=mode==='character'&&!item.walk?'Caminhada ainda não disponível para este operador.':'';wake()}).catch(()=>{if(epoch!==token)return;$('nhViewStatus').textContent='Modelo 3D indisponível. Você ainda pode selecionar o equipamento.';});}
function setMode(m){mode=m;for(const b of dialog.querySelectorAll('[data-nh-mode]'))b.setAttribute('aria-pressed',String(b.dataset.nhMode===m));select(m==='character'?api.character():api.weapon())}
$('nhArsenalBtn').onclick=()=>{dialog.showModal();setMode('weapon')};$('nhOperatorTag').onclick=()=>{dialog.showModal();setMode('character')};$('nhInspectClose').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{epoch++;inspectItem=null;drag=null;refreshHero()});dialog.querySelectorAll('[data-nh-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.nhMode));$('nhEquip').onclick=()=>{if(mode==='character')api.equipCharacter(picked);else api.equipWeapon(picked);describe();summary();$('nhEquipStatus').textContent='Equipado com sucesso.'};$('nhSkins').onclick=()=>{dialog.close();api.skins()};view.addEventListener('pointerdown',e=>{if(!inspectItem||drag||!e.isPrimary)return;drag={x:e.clientX,y:e.clientY,id:e.pointerId};view.setPointerCapture(e.pointerId)});view.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;angle+=(e.clientX-drag.x)*.012;const limit=mode==='weapon'?.28:.4;pitch=Math.max(-limit,Math.min(limit,pitch+(e.clientY-drag.y)*.006));drag.x=e.clientX;drag.y=e.clientY;wake()});for(const ev of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(ev,()=>drag=null);
new MutationObserver(refreshHero).observe(menu,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(dialog.open)wake();else refreshHero()}});document.addEventListener('nh:intro-done',refreshHero);addEventListener('nhskin',refreshHero);modes.addEventListener('close',refreshHero);for(const e of ['resize','orientationchange'])addEventListener(e,()=>{if(active()&&shown)wake()});reduced.addEventListener('change',refreshHero);refreshHero();
