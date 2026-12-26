// Run with node --test tests/wager-staging.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const funcs = [...html.matchAll(/function (wagerStagingVisible|wagerStagingReady|wagerTestKind)\([^)]*\)\{[^\n]*\}/g)].map(x=>x[0]).join('\n');
const { wagerStagingVisible, wagerStagingReady, wagerTestKind } =
  new Function(funcs+'\nreturn {wagerStagingVisible,wagerStagingReady,wagerTestKind}')();
const config = {wagerStaging:true};
const sandbox = {user:{id:'test'},info:{real_money:false}};
test('only explicit staging and strictly fictional balance permit spending',()=>{
  assert.equal(wagerStagingReady(sandbox,config),true);
  assert.equal(wagerStagingReady(sandbox,{}),false);
  assert.equal(wagerStagingReady({user:{},info:{real_money:true}},config),false);
  assert.equal(wagerStagingReady({user:{},info:null},config),false);
  assert.equal(wagerStagingReady({user:null},config),false);
  assert.equal(wagerStagingVisible({user:null},config),true);
});
test('only X1 and team wagers are offered for winner-takes-prize staging',()=>{
  assert.equal(wagerTestKind('duel'),true);
  assert.equal(wagerTestKind('team'),true);
  assert.equal(wagerTestKind('ffa'),false);
});
test('shared lobby gate no longer excludes Arena 3D',()=>{
  const start = html.indexOf('function drawBet()');
  const end = html.indexOf("$('betSize').onclick",start);
  assert.ok(start>=0&&end>start);
  assert.doesNotMatch(html.slice(start,end),/room\.world\s*===\s*['"]arena['"]/);
  assert.match(html.slice(start,end),/wagerStagingReady/);
  assert.match(html.slice(start,end),/ARCal\.ready\(room\)/);
});
test('inline classic source parses',()=>{
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
    if (/\bsrc\s*=|type=/.test(match[1])||!match[2].trim()) continue;
    assert.doesNotThrow(()=>new Function(match[2]));
  }
});
