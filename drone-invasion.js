/* NEEWHONOR Drone Invasion — fictional low-poly 3D geometry projected onto
   the existing 2D effects canvas: no extra WebGL context, model or detector. */
(function(root){
  const TYPES=[
    {name:'Neew Scout',hp:45,speed:.47,size:.48,points:100,color:'#46caff',hit:4,interval:7},
    {name:'Neew Hunter',hp:80,speed:.38,size:.62,points:200,color:'#ff5d53',hit:7,interval:5},
    {name:'Neew Titan',hp:180,speed:.20,size:.97,points:350,color:'#e8b44c',hit:10,interval:6},
    {name:'Neew Phantom',hp:70,speed:.65,size:.55,points:300,color:'#b18aff',hit:6,interval:4.8},
    {name:'Neew Omega',hp:480,speed:.14,size:1.55,points:1200,color:'#ff823b',hit:13,interval:4}
  ];
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rad=Math.PI/180;
  const mul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
  const inv=q=>[-q[0],-q[1],-q[2],q[3]],axis=(i,a)=>{const q=[0,0,0,Math.cos(a/2)];q[i]=Math.sin(a/2);return q};
  const rotate=(q,v)=>mul(mul(q,[...v,0]),inv(q)).slice(0,3);
  const orient=(a,b,c,o)=>mul(mul(mul(mul(axis(1,a*rad),axis(0,b*rad)),axis(2,-c*rad)),axis(0,-Math.PI/2)),axis(2,-o*rad));
  function wavePlan(n){if(n%5===0)return [4,...Array.from({length:Math.min(3,n/5)},()=>1)];
    const count=Math.min(6,2+Math.floor(n/2));return Array.from({length:count},(_,i)=>(i+n-1)%Math.min(4,n))}
  function chooseTarget(list,x,y){return list.filter(d=>Math.hypot(d.sx-x,d.sy-y)<=d.radius).sort((a,b)=>a.depth-b.depth)[0]||null}
  // Low-poly cuboid geometry with six shaded surfaces; all coordinates are 3D.
  function box(out,x,y,z,w,h,d,c,rot=0){
    const u=w/2,v=h/2,t=d/2,cs=Math.cos(rot),sn=Math.sin(rot);
    const vertices=[[-u,-v,-t],[u,-v,-t],[u,v,-t],[-u,v,-t],[-u,-v,t],[u,-v,t],[u,v,t],[-u,v,t]].map(p=>[x+p[0]*cs+p[2]*sn,y+p[1],z-p[0]*sn+p[2]*cs]);
    [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]].forEach((f,i)=>out.push({v:f.map(k=>vertices[k]),c,shade:[.78,.65,.52,1,.72,.86][i]}));
  }
  function geometry(type,spin){
    const p=[],t=TYPES[type],dark='#273343',steel=type===2?'#74715d':'#647787',light=t.color;
    box(p,0,0,0,.68,.26,.88,steel);box(p,0,.18,-.07,.42,.13,.43,dark);box(p,0,-.05,-.46,.40,.21,.08,light);
    box(p,0,.005,-.51,.19,.095,.04,'#d7f6ff');
    const count=type===4?6:4,reach=type===4?1.06:.83;
    for(let i=0;i<count;i++){const a=i*2*Math.PI/count+Math.PI/4,x=Math.sin(a)*reach,z=Math.cos(a)*reach;
      box(p,x*.5,.02,z*.5,.14,.12,reach,steel,a);box(p,x,.05,z,.25,.23,.25,dark);
      box(p,x,.20,z,.36,.065,.09,light);box(p,x,.28,z,.66,.025,.085,'#a4b4c0',spin+i);
      box(p,x,.28,z,.66,.025,.085,'#a4b4c0',spin+i+Math.PI/2);
    }
    if(type===2||type===4){box(p,.35,-.08,-.05,.24,.31,.52,dark);box(p,-.35,-.08,-.05,.24,.31,.52,dark)}
    if(type===3){box(p,.39,0,.3,.11,.08,.56,light);box(p,-.39,0,.3,.11,.08,.56,light)}
    if(type===4){box(p,0,.32,0,.55,.16,.50,light);box(p,0,-.23,-.14,.32,.15,.46,steel)}
    return p;
  }
  class Game{
    constructor(opts={}){this.rng=opts.rng||Math.random;this.onWave=opts.onWave||(()=>{});this.onDamage=opts.onDamage||(()=>{});this.onKill=opts.onKill||(()=>{});this.onFinish=opts.onFinish||(()=>{});this.wave=0;this.score=0;this.kills=0;this.enemies=[];this.wait=0;this.elapsed=0;this.last=null;this.q=[0,0,0,1];this.origin=null;this.sensor=false;this.yaw=0;this.pitch=0;this.projected=[];this.active=true;this.finished=false;}
    sensorUpdate(a,b,c,o){if(![a,b,c].every(Number.isFinite))return;const q=orient(a,b,c,o||0);if(!this.origin)this.origin=q;this.q=mul(inv(this.origin),q);this.sensor=true;}
    drag(dx,dy){if(this.sensor)return;this.yaw-=dx*.005;this.pitch=clamp(this.pitch-dy*.005,-1.2,1.2);this.q=mul(axis(1,this.yaw),axis(0,this.pitch));}
    spawnWave(){this.wave++;if(this.wave>10){this.finish(true);return}
      this.enemies=wavePlan(this.wave).map((type,i)=>{const t=TYPES[type],a=(i===0?0:(i%2?1:-1)*Math.ceil(i/2)*.34)+(this.rng()-.5)*.24;
        return {id:this.wave+'-'+i,type,hp:t.hp,max:t.hp,angle:a,height:(this.rng()-.5)*1.8,depth:5+this.rng()*2+i*.45,phase:this.rng()*6.28,attack:t.interval+this.rng()*3,hitFlash:0}});
      this.onWave(this.wave);
    }
    step(now,paused=false){if(!this.active)return;if(this.last===null)this.last=now;const dt=Math.min(.10,Math.max(0,(now-this.last)/1000));this.last=now;if(paused)return;
      this.elapsed+=dt;
      if(!this.enemies.length){this.wait-=dt;if(this.wait<=0)this.spawnWave();return}
      for(const d of this.enemies){const t=TYPES[d.type];d.angle+=Math.sin(this.elapsed*.9+d.phase)*t.speed*dt*.29;d.depth=Math.max(2.8,d.depth-t.speed*dt*.27);d.hitFlash=Math.max(0,d.hitFlash-dt);d.attack-=dt;
        if(d.attack<=0){d.attack=t.interval;this.onDamage(t.hit,t.name);if(!this.active)return}}
    }
    project(w,h,z){const f=Math.max(w,h)/2/Math.tan(34*rad)*z,qi=inv(this.q);this.projected=[];
      for(const d of this.enemies){const t=TYPES[d.type],pos=[Math.sin(d.angle)*d.depth,d.height+Math.sin(this.elapsed*1.9+d.phase)*.28,-Math.cos(d.angle)*d.depth],p=rotate(qi,pos),depth=-p[2];if(depth<=.45)continue;
        const sx=w/2+p[0]*f/depth,sy=h/2-p[1]*f/depth,radius=Math.max(16,t.size*f/depth*.95);if(sx+radius<0||sx-radius>w||sy+radius<0||sy-radius>h)continue;
        this.projected.push({d,pos,sx,sy,radius,depth,f,qi,w,h});}
      return this.projected;
    }
    aim(w,h,z){return chooseTarget(this.project(w,h,z),w/2,h/2)}
    damage(target,amount){if(!this.active||!target||!this.enemies.includes(target.d))return null;const d=target.d,hit=Math.min(d.hp,Math.max(0,amount));d.hp-=hit;d.hitFlash=.14;let killed=false;
      if(d.hp<=0){killed=true;this.enemies=this.enemies.filter(x=>x!==d);this.kills++;this.score+=TYPES[d.type].points;this.onKill(TYPES[d.type],this);if(!this.enemies.length)this.wait=1.6}
      return {hit,killed,sx:target.sx,sy:target.sy}}
    shoot(w,h,z,amount){return this.damage(this.aim(w,h,z),amount)}
    blast(w,h,z,amount){return this.project(w,h,z).filter(p=>Math.hypot(p.sx-w/2,p.sy-h/2)<Math.min(w,h)*.42).map(p=>this.damage(p,amount)).filter(Boolean)}
    finish(won){if(!this.active)return;this.active=false;this.finished=true;this.onFinish(won,this)}
    draw(g,w,h,z){const ps=this.project(w,h,z).sort((a,b)=>b.depth-a.depth);
      for(const p of ps){const d=p.d,t=TYPES[d.type],s=t.size,ang=d.angle+Math.sin(this.elapsed+d.phase)*.3,meshes=geometry(d.type,this.elapsed*35),faces=[];
        for(const m of meshes){const v=m.v.map(v=>{const c=Math.cos(ang),n=Math.sin(ang);return rotate(p.qi,[p.pos[0]+s*(v[0]*c+v[2]*n),p.pos[1]+s*v[1],p.pos[2]+s*(-v[0]*n+v[2]*c)])});if(v.some(a=>a[2]>=-.2))continue;faces.push({v,c:m.c,shade:m.shade,depth:v.reduce((n,a)=>n-a[2],0)/v.length})}
        faces.sort((a,b)=>b.depth-a.depth);g.save();
        for(const a of faces){g.beginPath();a.v.forEach((v,i)=>{const x=w/2+v[0]*p.f/(-v[2]),y=h/2-v[1]*p.f/(-v[2]);i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();g.fillStyle=d.hitFlash?'#ffdab5':a.c;g.fill();g.fillStyle='rgba(0,0,0,'+(1-a.shade)*.65+')';g.fill();g.strokeStyle='#16202c';g.lineWidth=.65;g.stroke()}
        const bw=Math.min(106,p.radius*1.35),by=p.sy-p.radius*.58-19;g.fillStyle='#18212d';g.fillRect(p.sx-bw/2,by,bw,5);g.fillStyle=t.color;g.fillRect(p.sx-bw/2,by,bw*d.hp/d.max,5);
        g.font='bold 11px system-ui';g.textAlign='center';g.fillStyle='#fff';g.strokeStyle='#111';g.lineWidth=3;g.strokeText(t.name,p.sx,by-5);g.fillText(t.name,p.sx,by-5);g.restore();
      }
    }
  }
  const api={Game,TYPES,wavePlan,chooseTarget,orient,rotate,geometry};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.DroneInvasion=api;
})(typeof globalThis!=='undefined'?globalThis:this);
