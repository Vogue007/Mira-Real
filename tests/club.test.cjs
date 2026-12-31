// Club 18+: o botão depende do config.js, a idade é decidida pelo servidor e nada do servidor vai para o repositório público.
const fs=require('fs'),path=require('path'),assert=require('assert'),root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
assert.match(read('index.html'),/<button id="bClub" type="button" hidden>/);
assert.match(read('config.js'),/club: 'wss:\/\/arena\.neewhonor\.com\/club-ws'/);
assert.ok(!/clubTeste/.test(read('config.js')),'contas de teste nunca no site');
const club=read('club/club.js');for(const m of club.matchAll(/from '\.\/([\w.-]+)\?v=\d+'/g))assert.ok(fs.existsSync(path.join(root,'club',m[1])),m[1]);
assert.ok(!fs.readdirSync(path.join(root,'club')).some(f=>/\.mjs$|servidor|regras|contas/.test(f)));
assert.ok(fs.existsSync(path.join(root,'club',JSON.parse(read('club/musica.json')).faixa)));
console.log('club ok');
