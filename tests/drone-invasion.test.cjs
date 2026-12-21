const assert=require('node:assert/strict');
const {Game,TYPES,wavePlan,geometry,orient,rotate,chooseTarget}=require('../drone-invasion.js');
assert.equal(TYPES.length,5);assert(wavePlan(5).includes(4));assert(wavePlan(10).includes(4));assert(wavePlan(8).includes(3));
for(let t=0;t<5;t++){const faces=geometry(t,0.5);assert(faces.length>=50);assert(faces.every(f=>f.v.flat().every(Number.isFinite)))}
let kills=0,damage=0,finish=null;
const g=new Game({rng:()=>.5,onKill:()=>kills++,onDamage:d=>damage+=d,onFinish:w=>finish=w});g.step(0);assert.equal(g.wave,1);
let projected=g.project(800,450,1);assert(projected.length>=1);
let target=g.aim(800,450,1);assert(target);let hit=g.shoot(800,450,1,1000);assert(hit.killed);assert.equal(kills,1);assert(g.score>0);
for(let wave=1;wave<=10;wave++){assert.equal(g.wave,wave);while(g.enemies.length){let d=g.enemies[0];g.damage({d,sx:0,sy:0},10000)}for(let i=0;i<20;i++)g.step((wave*20+i)*100)}
assert.equal(finish,true);assert.equal(g.finished,true);assert.equal(g.active,false);
const g2=new Game({rng:()=>.5,onDamage:d=>damage+=d});g2.step(0);for(let i=1;i<110;i++)g2.step(i*100);assert(damage>0);const elapsed=g2.elapsed;g2.step(11200,true);assert.equal(g2.elapsed,elapsed);
g2.sensorUpdate(10,90,0,0);assert(g2.sensor);assert(Math.abs(g2.q[3]-1)<.00001);
assert.equal(chooseTarget([{sx:100,sy:100,radius:5,depth:3}],0,0),null);
console.log('PASS: cinco modelos, 10 ondas, chefões, pontuação, mira, pausa, dano e orientação');
