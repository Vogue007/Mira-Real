// Replay da arena pública: reconstrução a partir das posições registradas no servidor (não é a gravação da tela).
import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneModel } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/SkeletonUtils.js';
import { PUBLIC_MAP } from './public-map.js?v=3';

const FILES = { luna: 'lunar', raven: 'shadow', atlas: 'obsidian', maya: 'ember', kaio: 'neon' };
let current = null;
export function showReplay(clip, npc, honor, text) {
  if (!clip?.frames?.length) return;
  current?.close();
  const wrap = document.createElement('div'); wrap.id = 'pubReplay';
  const note = document.createElement('p'); note.textContent = text || (npc ? 'Quem te eliminou foi um NPC, que não tem tela para gravar. Esta é uma reconstrução aproximada, sem som.' : 'A gravação não chegou. Esta é uma reconstrução aproximada, sem som.');
  const canvas = document.createElement('canvas'), bar = document.createElement('div');
  const replayButton = document.createElement('button'), closeButton = document.createElement('button'); replayButton.type = closeButton.type = 'button'; replayButton.textContent = 'Rever'; closeButton.textContent = 'Fechar';
  bar.append(replayButton, closeButton); wrap.append(canvas, note, bar); document.getElementById('pub').appendChild(wrap);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:false }); renderer.setSize(640,360,false); renderer.setPixelRatio(1);
  const own = honor?.replayScene?.(renderer), { scene } = own || PUBLIC_MAP.build(); const camera = new THREE.PerspectiveCamera(60,16/9,.05,600); camera.rotation.order='YXZ';
  const figures = new Map(), frames = clip.frames, duration = Math.max(1000,frames.at(-1).at - frames[0].at);
  const tracer = new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffbd63})); tracer.visible=false; scene.add(tracer);
  let raf = 0, begin = 0, lastDraw = 0, closed = false;
  const models = {}, loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const charOf = id => FILES[clip.chars?.[id]] ? clip.chars[id] : 'luna', ids = new Set(frames.flatMap(f => f.players.map(p => p.id))); ids.delete(clip.viewerId);
  const ready = Promise.all([...new Set([...ids].map(charOf))].map(async key => {
    const gltf = await loader.loadAsync(new URL('./models/chars/' + FILES[key] + '.glb?v=2', import.meta.url).href);
    const bounds = new THREE.Box3().setFromObject(gltf.scene), height = bounds.max.y - bounds.min.y; if (!(height > 0)) return;
    for (const a of gltf.animations) if (!/death/i.test(a.name)) for (const track of a.tracks) if (/(hips|pelvis)\.position$/i.test(track.name)) { const v = track.values, x = v[0], z = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x; v[i + 2] = z; } }
    models[key] = { scene: gltf.scene, animations: gltf.animations, scale: 1.78 / height, y0: -bounds.min.y * (1.78 / height) };
  })).catch(() => {}); // sem o modelo, aparece uma figura simples
  function draw(now) {
    if (closed) return;
    if (!begin) begin=now;
    const dt=lastDraw ? Math.min(.1,(now-lastDraw)/1000) : 0; lastDraw=now;
    const time = frames[0].at + Math.min(duration,now-begin);
    let frameIndex=0; for(let i=1;i<frames.length;i++){if(frames[i].at>time)break;frameIndex=i;} const frame=frames[frameIndex], previous=frames[Math.max(0,frameIndex-1)];
    const viewer = frame.players.find(p => p.id===clip.viewerId); if (viewer) { camera.position.set(viewer.x,viewer.y+1.6,viewer.z); camera.rotation.set(viewer.pitch,viewer.yaw,0); }
    for (const figure of figures.values()) figure.visible=false;
    for (const p of frame.players) if (p.id!==clip.viewerId) {
      let figure=figures.get(p.id);
      if (!figure) {
        figure=new THREE.Group();
        const model = models[charOf(p.id)];
        if (model) {
          const operator=cloneModel(model.scene); operator.scale.setScalar(model.scale); operator.position.y=model.y0; operator.rotation.y=Math.PI;
          operator.traverse(o=>{if(o.isMesh){o.geometry=o.geometry.clone(); if(Array.isArray(o.material))o.material=o.material.map(m=>m.clone());else if(o.material)o.material=o.material.clone();}});
          const mixer=new THREE.AnimationMixer(operator),actions={}; for(const animation of model.animations) { const action=mixer.clipAction(animation); if(/death/i.test(animation.name)){action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;} actions[animation.name]=action; }
          figure.userData.mixer=mixer; figure.userData.actions=actions;
          figure.add(operator);
        } else { const placeholder=new THREE.Mesh(new THREE.CapsuleGeometry(.3,1.1,3,6),new THREE.MeshStandardMaterial({color:0x5c6e7c})); placeholder.position.y=.85; figure.add(placeholder); }
        scene.add(figure); figures.set(p.id,figure);
      }
      const before=previous.players.find(q=>q.id===p.id),moved=!!before && Math.hypot(p.x-before.x,p.z-before.z)>.001;
      figure.visible=true; figure.position.set(p.x,p.y,p.z);
      figure.rotation.set(!figure.userData.mixer && (!p.alive || p.stance===2) ? -Math.PI/2 : 0,p.yaw,0);
      const actions=figure.userData.actions;
      if(actions){const name=!p.alive?'Death_Shot':p.stance===2?(moved?'Prone_Crawl_2':'Prone_Idle'):p.stance===3?'Slide':p.stance===1?(moved?'Cautious_Crouch_Walk_Forward_inplace':'Squat_Stance'):'Walking';
        const action=actions[name]; if(action){if(figure.userData.action!==action){figure.userData.action?.stop();action.reset().play();figure.userData.action=action;} action.timeScale=!p.alive||moved?1:0; if(!moved&&p.stance===1)action.time=action.getClip().duration*.45;} figure.userData.mixer.update(dt);}
    }
    tracer.visible=false;
    let event=null; for(let i=(clip.events||[]).length-1;i>=0;i--){const candidate=clip.events[i];if(candidate.at<=time && time-candidate.at<160){event=candidate;break;}}
    if(event){const shooter=frame.players.find(p=>p.id===event.shooter),target=frame.players.find(p=>p.id===event.target); if(shooter){const start=new THREE.Vector3(shooter.x,shooter.y+1.4,shooter.z),end=target?new THREE.Vector3(target.x,target.y+1,target.z):start.clone().add(new THREE.Vector3(-Math.sin(shooter.yaw),0,-Math.cos(shooter.yaw)).multiplyScalar(15));tracer.geometry.setFromPoints([start,end]);tracer.visible=true;}}
    renderer.render(scene,camera);
    if (now-begin < duration) raf=requestAnimationFrame(draw);
  }
  function start() { cancelAnimationFrame(raf); begin=0; lastDraw=0; raf=requestAnimationFrame(draw); }
  function close() {
    if (closed) return; closed=true; cancelAnimationFrame(raf);
    if (own) own.release(); else scene.traverse(o => { o.geometry?.dispose(); if (Array.isArray(o.material)) o.material.forEach(m=>m.dispose()); else o.material?.dispose(); });
    renderer.dispose(); wrap.remove(); if (current?.close===close) current=null;
  }
  replayButton.onclick=start; closeButton.onclick=close; current={close}; ready.then(() => { if (!closed) start(); });
}
