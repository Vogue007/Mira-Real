const assert=require('node:assert/strict');
const {palette,clean,ready,match}=require('../ar-calibration.js');
const red=palette[0][1],blue=palette[1][1],green=palette[2][1],white=palette[6][1];
const p=(id,team)=>({id,team,alive:true});
const r={arVersion:2,world:'ar',players:[p('a',0),p('b',1)],arMarks:{a:{b:red},b:{a:blue}}};
assert(ready(r));assert.equal(match(r,'a',[229,57,53]).id,'b');
assert.equal(match(r,'a',[30,99,229]),null);assert.equal(match(r,'b',[30,99,229]).id,'a');
assert.equal(match(r,'a',null),null);assert.equal(match(r,'a',[NaN,0,0]),null);
assert.equal(match(r,'a',[999,0,0]),null);
assert.equal(match(r,'a',[240,240,240]),null);
assert(!ready({...r,arMarks:{a:{b:red}}}));assert(ready({...r,world:'arena',arMarks:{}}));
assert(!ready({...r,arVersion:1}));assert.equal(match({...r,arVersion:1},'a',[229,57,53]),null);
const multi={...r,players:[p('a',0),p('b',1),p('c',0),p('d',1)],arMarks:{a:{b:red,c:green,d:white}}};
assert.equal(match(multi,'a',[229,57,53]).id,'b');
assert.equal(match(multi,'a',[47,168,79]),null); // allied shirt
multi.players[1].alive=false;assert.equal(match(multi,'a',[229,57,53]),null);
assert.equal(match(multi,'a',[242,242,242]).id,'d');
assert.equal(clean(multi,'a',{b:red,c:red,d:white}),null);
assert.equal(clean(multi,'a',{b:red,c:green}),null);
assert.equal(clean(multi,'a',{b:red,c:green,d:'#123456'}),null);
let ten={arVersion:2,world:'ar',players:Array.from({length:10},(_,i)=>p('p'+i,i)),arMarks:{}};
for(const me of ten.players){ten.arMarks[me.id]=Object.fromEntries(ten.players.filter(x=>x!==me).map((x,i)=>[x.id,palette[i][1]]));}
assert(ready(ten));
const ambiguous={...multi,players:[p('a',0),p('b',1),p('c',2)],arMarks:{a:{b:red,c:palette[4][1]}}};
assert.equal(match(ambiguous,'a',[242,89,26]),null);
console.log('PASS: X1, cores por observador, validação, aliados, eliminados, ambiguidade, 10 jogadores e Arena');
