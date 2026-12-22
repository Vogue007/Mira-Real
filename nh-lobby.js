/* Presentation only: existing licensed game assets, no combat, network or payment changes. */
const api = window.NHLobbyBridge;
const $ = id => document.getElementById(id);
const menu = $('menu'), dialog = $('nhInspect'), art = menu.querySelector('.art');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const files = {pistol:'pistol.glb',rifle:'arms_m4.glb',sniper:'rifle.glb',mpistol:'mpistol.glb',smg:'smg.glb',carbine:'carbine.glb'};
let mode = 'character', picked = '', studio, engine, epoch=0, frame=0, angle=0, pitch=0, zoom=1, drag=null;
let heroKey='', heroLoading='', heroFailed='';
const turnControls=['nhZoomIn','nhZoomOut'];
function controls(on){turnControls.forEach(id=>$(id).disabled=!on);$('nhGestureHint').hidden=!on}
function summary(){const c=api.characters().find(x=>x.key===api.character()),w=api.weapons().find(x=>x.key===api.weapon());$('nhArsenalSummary').textContent=[c?.name,w?.name].filter(Boolean).join(' · ')||'Escolher equipamento e personagem';}
const base = new URL('./models/', import.meta.url);
const view = $('nhInspectCanvas'), hero = $('nhOperatorCanvas');
let libs;
function libraries(){return libs ||= Promise.all([import('three'),import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js'),import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js'),import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/environments/RoomEnvironment.js')]);}
async function createStudio(){const [T,{GLTFLoader},{MeshoptDecoder},{RoomEnvironment}]=await libraries();const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;const scene=new T.Scene(),pm=new T.PMREMGenerator(renderer),env=new RoomEnvironment();scene.environment=pm.fromScene(env,.04).texture;env.dispose();pm.dispose();scene.add(new T.HemisphereLight(0xe4eeff,0x353942,1.15));for(const [color,power,x,y,z] of [[0xffffff,2,2,3,4],[0xe2edff,1.4,-3,2,-2]]){const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l)}const camera=new T.PerspectiveCamera(33,1,.05,30);const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);return {T,renderer,scene,camera,loader,items:new Map()};}
function getStudio(){return engine ||= createStudio().then(s=>studio=s);}
// Keep authored colors and textures; only repair blank placeholder materials in the showroom.
const finishes={pistol:0x343b42,rifle:0x3e4549,sniper:0x3d4744,mpistol:0x35383f,smg:0x41494b,carbine:0x575443};
function restoreWeaponMaterials(m,key){
  m.traverse(o=>{
    if(!o.isMesh||!o.material)return;
    const fix=mat=>{
      if(!mat?.color||mat.map||mat.vertexColors||mat.transparent||mat.opacity<.99)return mat;
      const {r,g,b}=mat.color;
      if(Math.min(r,g,b)<.83||Math.max(r,g,b)-Math.min(r,g,b)>.08)return mat;
      const c=mat.clone(),label=(o.name+' '+mat.name).toLowerCase();
      c.color.set(/grip|polymer|rubber|stock|handle/.test(label)?0x26292d:/steel|metal|barrel|bolt/.test(label)?0x5a6066:finishes[key]);
      if('metalness' in c)c.metalness=Math.min(.65,c.metalness||.25);
      if('roughness' in c)c.roughness=Math.max(.38,c.roughness||.5);
      return c;
    };
    o.material=Array.isArray(o.material)?o.material.map(fix):fix(o.material);
  });
}
function prepareCharacter(T,m,animations){
  const name=c=>c.name.toLowerCase().replace(/[^a-z0-9]+/g,'_');
  const walk=animations.find(c=>/^(walking|walk)(_|$)/.test(name(c))&&!/crouch|back|left|right|turn|side/.test(name(c)))||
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
function animateCharacter(item,walking,dt){
  if(!item.mixer)return;
  const clip=reduced.matches?null:(walking?item.walk||item.idle:item.idle);
  if(item.current!==clip){item.mixer.stopAllAction();item.current=clip;if(clip)item.mixer.clipAction(clip).reset().play();}
  if(clip)item.mixer.update(dt);
}
async function load(kind,key){const s=await getStudio(),id=kind+':'+key;if(s.items.has(id))return s.items.get(id);const ch=api.characters().find(c=>c.key===key);const path=kind==='character'?'chars/'+ch.file+'.glb':files[key];const promise=s.loader.loadAsync(new URL(path,base).href).then(g=>{const {T}=s,m=g.scene;if(kind==='weapon'&&key==='rifle'){const remove=[];m.traverse(o=>{if(o.isSkinnedMesh||o.name==='Mag2')remove.push(o)});remove.forEach(o=>o.removeFromParent());m.rotation.y=-Math.PI/2}if(kind==='weapon')restoreWeaponMaterials(m,key);m.updateMatrixWorld(true);const box=new T.Box3().setFromObject(m),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());if(!Number.isFinite(size.length())||size.length()<.001)throw Error('Modelo vazio');const inner=new T.Group();inner.add(m);inner.position.copy(center).multiplyScalar(-1);const root=new T.Group();root.add(inner);root.scale.setScalar((kind==='character'?1.8:1.5)/Math.max(size.x,size.y,size.z));root.visible=false;s.scene.add(root);const movement=kind==='character'?prepareCharacter(T,m,g.animations):{};return {root,...movement};});s.items.set(id,promise);try{return await promise}catch(e){s.items.delete(id);throw e}}
function draw(canvas,item,kind,yaw,scale,time,dt,tilt=0,walking=false){if(!studio||!canvas.clientWidth||!canvas.clientHeight)return;const {renderer,scene,camera}=studio;const w=Math.round(canvas.clientWidth*Math.min(devicePixelRatio,1.5)),h=Math.round(canvas.clientHeight*Math.min(devicePixelRatio,1.5));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}renderer.setSize(w,h,false);camera.aspect=w/h;const f=Math.tan(camera.fov*Math.PI/360),distance=Math.max(1.05/f,1.05/(f*camera.aspect));camera.position.set(0,kind==='weapon'?.3:.06,distance/scale);camera.lookAt(0,0,0);camera.updateProjectionMatrix();scene.traverse(o=>{if(o.parent===scene&&o.isGroup)o.visible=false});item.root.visible=true;item.root.rotation.set(tilt,yaw,0,'YXZ');item.root.position.y=kind==='character'&&!reduced.matches&&!item.walk?Math.sin(time*1.5)*.009:0;if(kind==='character')animateCharacter(item,walking,dt);renderer.render(scene,camera);const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);ctx.drawImage(renderer.domElement,0,0,w,h);item.root.visible=false;}
let heroItem,inspectItem,last=0;
function active(){return !document.hidden&&!window.nhIntroActive&&menu.classList.contains('on')}
function tick(now){frame=0;if(!active()&&!dialog.open)return;const dt=Math.min(.05,(now-last)/1000||0);if(now-last>=33){last=now;if(dialog.open&&inspectItem){draw(view,inspectItem,mode,angle,zoom,now/1000,dt,pitch,mode==='character')}else if(active()&&heroItem){draw(hero,heroItem,'character',reduced.matches?0:Math.sin(now/3500)*.24,1,now/1000,dt)}}if((dialog.open&&inspectItem)||(active()&&heroItem))frame=requestAnimationFrame(tick)}
function wake(){if(!frame)frame=requestAnimationFrame(tick)}
function refreshHero(){if(!active()||dialog.open)return;summary();const key=api.character(),ch=api.characters().find(c=>c.key===key);$('nhOperatorTag').textContent=ch?.name||'';$('nhOperatorTag').hidden=!ch;if(key===heroLoading)return;if(key===heroKey&&heroItem){art.querySelector('video')?.pause();wake();return}heroLoading=key;const fallback=$('nhOperatorFallback');fallback.src='assets/cards/'+ch.file+'_s.webp';fallback.hidden=false;art.classList.remove('nh-stage-ready');art.classList.add('nh-stage-fallback');art.querySelector('video')?.pause();if(key===heroFailed){heroLoading='';return}load('character',key).then(item=>{if(api.character()!==key)return;heroKey=key;heroItem=item;art.classList.remove('nh-stage-fallback');art.classList.add('nh-stage-ready');fallback.hidden=true;const video=art.querySelector('video');video?.pause();wake()}).catch(()=>{heroFailed=key;art.classList.remove('nh-stage-ready');heroItem=null;}).finally(()=>{if(heroLoading===key)heroLoading=''})}
function describe(){const list=mode==='character'?api.characters():api.weapons();const item=list.find(x=>x.key===picked);$('nhInspectTitle').textContent=item.name;$('nhInspectDetail').textContent=item.detail||'';$('nhChoices').replaceChildren(...list.map(x=>{const b=document.createElement('button');b.type='button';b.textContent=x.name;b.setAttribute('aria-pressed',String(x.key===picked));b.dataset.equipped=String(x.key===(mode==='character'?api.character():api.weapon()));b.addEventListener('click',()=>select(x.key));return b}));const equipped=(mode==='character'?api.character():api.weapon())===picked;$('nhEquip').textContent=equipped?'Equipado':'Equipar';$('nhEquip').disabled=equipped||mode==='character'&&!api.hasProfile();$('nhEquipStatus').textContent=mode==='character'&&!api.hasProfile()?'Crie seu perfil para salvar o personagem.':'';$('nhSkins').hidden=mode!=='weapon';}
function select(key){picked=key;angle=0;pitch=0;zoom=1;inspectItem=null;const token=++epoch;controls(false);describe();$('nhViewStatus').textContent='Carregando modelo 3D…';const ctx=view.getContext('2d');ctx.clearRect(0,0,view.width,view.height);const image=$('nhModelFallback'),ch=api.characters().find(c=>c.key===key);image.hidden=mode!=='character';if(mode==='character')image.src='assets/chars/'+ch.file+'.webp';const fallback=$('nhWeaponFallback');fallback.hidden=mode!=='weapon';fallback.innerHTML=mode==='weapon'?api.icon(key):'';load(mode,key).then(item=>{if(epoch!==token||!dialog.open)return;inspectItem=item;image.hidden=true;fallback.hidden=true;controls(true);$('nhViewStatus').textContent=mode==='character'&&!item.walk?'Caminhada ainda não disponível para este operador.':'';wake()}).catch(()=>{if(epoch!==token)return;$('nhViewStatus').textContent='Modelo 3D indisponível. Você ainda pode selecionar o equipamento.';});}
function setMode(m){mode=m;for(const b of dialog.querySelectorAll('[data-nh-mode]'))b.setAttribute('aria-pressed',String(b.dataset.nhMode===m));select(m==='character'?api.character():api.weapon())}
$('nhArsenalBtn').onclick=()=>{dialog.showModal();setMode('weapon')};$('nhInspectClose').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{epoch++;inspectItem=null;drag=null;refreshHero()});dialog.querySelectorAll('[data-nh-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.nhMode));$('nhEquip').onclick=()=>{if(mode==='character')api.equipCharacter(picked);else api.equipWeapon(picked);describe();summary();$('nhEquipStatus').textContent='Equipado com sucesso.'};$('nhSkins').onclick=()=>{dialog.close();api.skins()};$('nhZoomIn').onclick=()=>{zoom=Math.min(1.8,zoom+.2);wake()};$('nhZoomOut').onclick=()=>{zoom=Math.max(.7,zoom-.2);wake()};view.addEventListener('pointerdown',e=>{if(!inspectItem||drag||!e.isPrimary)return;drag={x:e.clientX,y:e.clientY,id:e.pointerId};view.setPointerCapture(e.pointerId)});view.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;angle+=(e.clientX-drag.x)*.012;pitch=Math.max(-.55,Math.min(.55,pitch+(e.clientY-drag.y)*.006));drag.x=e.clientX;drag.y=e.clientY;wake()});for(const ev of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(ev,()=>drag=null);
new MutationObserver(refreshHero).observe(menu,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',refreshHero);document.addEventListener('nh:intro-done',refreshHero);refreshHero();
