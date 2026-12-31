const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname,'..');
const read = f=>fs.readFileSync(path.join(root,f),'utf8');
const src=read('intro-landscape.js');
const html=read('index.html');
assert.equal(JSON.parse(read('manifest.webmanifest')).orientation,'landscape');
assert.match(html,/id="rotOv"/);
assert.equal((html.match(/id="rotOv"/g)||[]).length,1);
assert(!html.includes('rotSkip'));
for(const f of ['intro-horizontal','intro-panoramica'])for(const e of ['.jpg','.mp4'])assert(fs.existsSync(path.join(root,'assets',f+e)),f+e);
assert.match(html,/#intro video\{[^}]*object-fit:cover/);
assert(!/Toque para pular/.test(html+read('i18n.js')));
assert.match(read('nh-home.css'),/#menu>main\{[^}]*grid-template:auto minmax\(0,1fr\)\/minmax\(0,1fr\) minmax\(0,calc\(40vw/); // lobby deitado: operador de um lado, comandos do outro
assert.match(read('sw.js'),/intro-landscape\.js/);
assert.match(read('sw.js'),/const V = 'nh-v\d+/);
function harness({mobile=true,portrait=true,failPlay=false,w=844,h=390}={}){
 let time=0,id=0,raf=new Map(),timers=[],events={};
 const el=()=>({style:{},events:{},attributes:{},hidden:false,open:false,inert:false,textContent:'',classList:{add(){}},addEventListener(n,fn){this.events[n]=fn},setAttribute(n,v){this.attributes[n]=v;if(n==='open')this.open=true},removeAttribute(n){delete this.attributes[n]},showModal(){this.open=true},close(){this.open=false},remove(){this.removed=true}});
 const gate=el(),rotate=el(),txt=el(),intro=el(),video=el(),screenEl=el();
 video.play=()=>{video.played=true;video.paused=false;if(failPlay)return Promise.reject(Error('blocked'));video.events.playing?.();return Promise.resolve()};video.pause=()=>video.paused=true;video.load=()=>{};intro.querySelector=()=>video;
 const map={intro,rotOv:gate,rotGo:rotate,rotTxt:txt};
 const media={matches:portrait,addEventListener(n,fn){this.fn=fn}};
 const doc={hidden:false,getElementById:n=>map[n],querySelectorAll:()=>[screenEl],addEventListener(n,fn){events[n]=fn},dispatchEvent(e){this.lastEvent=e.type}};
 const ctx={innerWidth:portrait?h:w,innerHeight:portrait?w:h,document:doc,navigator:{userAgent:mobile?'Android':'desktop',platform:'Linux',maxTouchPoints:mobile?1:0},screen:{},matchMedia:q=>q.includes('orientation')?media:{matches:mobile&&!q.includes('reduced-motion')},performance:{now:()=>time},requestAnimationFrame:fn=>{raf.set(++id,fn);return id},cancelAnimationFrame:i=>raf.delete(i),setTimeout:(fn,delay)=>timers.push({fn,at:time+delay}),Event:class{constructor(type){this.type=type}},window:{}};
 vm.runInNewContext(src,ctx);
 events.DOMContentLoaded();
 const advance=ms=>{for(let spent=0;spent<ms;spent+=50){time+=50;let q=[...raf.values()];raf.clear();for(const f of q)f(time);let due=timers.filter(t=>t.at<=time);timers=timers.filter(t=>t.at>time);for(const t of due)t.fn()}};
 const rotateTo=p=>{media.matches=p;media.fn()};
 return {gate,video,intro,screenEl,doc,advance,rotateTo,ctx};
}
(async()=>{
 const h=harness();assert(h.gate.open);assert(!h.video.played);h.advance(1000);assert(h.screenEl.inert);let prevented=false;h.gate.events.cancel({preventDefault(){prevented=true}});assert(prevented);
 h.rotateTo(false);assert(!h.gate.open);assert(h.video.played);h.advance(1050);assert(!h.intro.events.click);
 h.rotateTo(true);assert(h.gate.open);assert(h.video.paused);h.advance(9000);assert(h.ctx.window.nhIntroActive);
 h.rotateTo(false);h.advance(2900);assert(!h.video.paused);h.advance(500);assert(h.intro.removed);assert(!h.screenEl.inert);assert.equal(h.doc.lastEvent,'nh:intro-done');h.rotateTo(true);assert(h.gate.open);
 const d=harness({mobile:false,portrait:true});assert(!d.gate.open);d.advance(4450);assert(d.intro.removed);
 for(const [w,h2,f] of [[844,390,'panoramica'],[1024,460,'panoramica'],[1920,1080,'horizontal'],[1024,768,'horizontal']])for(const portrait of [true,false])assert.equal(harness({portrait,w,h:h2}).video.src,'assets/intro-'+f+'.mp4');
 const fallback=harness({portrait:false,failPlay:true});await Promise.resolve();await Promise.resolve();await Promise.resolve();fallback.advance(6450);assert(fallback.intro.removed);
 console.log('PASS: landscape required, four seconds without skip, full screen, pause/resume, desktop, video fallback, PWA and cache.');
})().catch(err=>{console.error(err);process.exit(1)});
