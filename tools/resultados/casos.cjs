// Resultados de mentira, com os mesmos campos que os servidores mandam. Só para conferir a tela; nada sai da página.
exports.CASOS = {
  treinoVitoria: ['pub', { kind: 'win', prize: 90, entry: 10, kills: 10, fee: 20, balance: 10080, last: true, clip: { text: 'Ver sua eliminação' } }],
  treinoDerrota: ['pub', { kind: 'lose', prize: 10, entry: 10, kills: 3, balance: 9990, by: 'Falcão (NPC)', clip: { text: 'Ver como você caiu' } }],
  treinoVivo: ['pub', { kind: 'safe', prize: 10, entry: 10, kills: 0, fee: 0, balance: 10000 }],
  ncVitoria: ['sv', { how: 'last', result: 970, start: 10, entry: 10, kills: 12, balance: 1234.56, time: 412000, place: 'Vale Verde · Que vença o melhor', clip: null }],
  ncDerrota: ['sv', { how: 'out', lost: 40, start: 10, entry: 10, kills: 3, balance: 12.5, by: 'Lobo', time: 95000, place: 'Morro do Sol · Que vença o melhor', clip: { text: 'Ver como você caiu' } }],
  ncExtracao: ['sv', { how: 'extracted', result: 15, start: 5, entry: 5, kills: 2, balance: 27.8, time: 61000, place: 'Morro do Sol · Extração' }],
  ncEmpate: ['sv', { how: 'draw', result: 480, sum: 960, group: 2, start: 10, entry: 10, kills: 5, balance: 490, place: 'Vale Verde · Que vença o melhor' }],
  ncCancelada: ['sv', { how: 'cancelled', why: 'server', returned: 10, entry: 10, balance: 100, place: 'Vale Verde' }],
  ncSemDevolucao: ['sv', { how: 'cancelled', returned: 0, entry: 10, balance: 90, place: 'Vale Verde' }],
  ncRevisao: ['sv', { how: 'review', result: 30, start: 10, entry: 10, kills: 1, balance: 90, place: 'Vale Verde' }],
  salaVitoria: ['salas', { kind: 'win', prize: 18.5, entry: 10.25, balance: 108.25, fee: 2, text: { title: 'VITÓRIA', again: 'Jogar outra nesta sala', close: 'Sair da sala', label: 'Prêmio guardado', sub: 'Sua equipe venceu a série. 2 x 1. O prêmio sai quando a outra equipe confirmar ou quando o prazo acabar.' } }],
  salaDevolvida: ['salas', { kind: 'safe', prize: 10, entry: 10, balance: 100, text: { title: 'ENTRADA DEVOLVIDA', again: 'Jogar outra nesta sala', close: 'Sair da sala', sub: 'Ninguém venceu a série. Sua entrada voltou para a carteira.' } }],
  semDados: ['pub', { kind: 'win', prize: undefined, entry: null, kills: null, balance: null }],
};
exports.abrir = (p, nome, o = {}) => p.evaluate(async ([caso, r, o]) => {
  const V = s => document.documentElement.innerHTML.match(s), v = o.v; if (typeof stopGame === 'function' && !document.getElementById('pub')) { const s = document.createElement('section'); s.id = 'pub'; s.className = 'screen nh'; document.querySelector('.screen').parentNode.append(s); const t = document.createElement('section'); t.id = 'salas'; t.className = 'screen nh'; s.after(t); }
  const R = await import('/public-result.js?v=' + v), S = await import('/public-survival.js' + (o.sv || '')); window.RES = R; window.SV = S; window.CLIQUES = []; const a = n => () => CLIQUES.push(n), act = { again: a('again'), close: a('close'), clip: a('clip'), video: a('video') };
  show(caso === 'salas' ? 'salas' : 'pub'); if (caso === 'sv') { S.result({ ...r }, { ...act, history: a('history') }, NHG.sfx, NHG.myFile()); if (r.how === 'out') S.videoButton('wait'); } else R.showResult({ ...r, unit: caso === 'salas' ? 'NC' : undefined, into: caso }, act, NHG.sfx, NHG.myFile());
  if (o.calmo) document.getElementById('pubResult').click();
}, [...exports.CASOS[nome], o]);
// Fim das partidas de câmera e dos treinos em sala: usa a função do próprio jogo
exports.dentro = async p => { // deixa o teste enxergar as variáveis do jogo, que ficam dentro de um bloco em index.html
  await p.route(u => u.pathname === '/', async r => { const x = await r.fetch(), t = await x.text(), i = t.lastIndexOf('}\n</script>\n<script type="module" src="nh-lobby'); await r.fulfill({ response: x, body: t.slice(0, i) + 'window.__dentro=c=>eval(c);' + t.slice(i) }); });
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__dentro && document.getElementById('nhArsenalBtn').onclick);
};
const FIM = `o => {
  const P = (id, name, team, kills, hp, color) => ({ id, name, team, kills, hp, alive: hp > 0, color }); me.id = 'eu'; solo = !!o.solo; myHp = o.won ? 63 : 0; MS = { ...(typeof MS === 'object' ? MS : {}), kills: 5, deaths: 1, shots: 42, hits: 17, snipe: 0 }; soloStats = { kills: 5, shots: 42, hits: 17 };
  const l = [P('eu', 'Teste', 0, 5, o.won ? 63 : 0, '#e53935'), P('b', 'Falcão', 1, 3, o.won ? 0 : 41, '#1e88e5')]; for (let i = 2; i < (o.n || 2); i++) l.push(P('j' + i, 'Jogador ' + i, i % 2, i, 100 - i * 9, '#43a047'));
  room = { code: 'TESTE', mode: o.n > 2 ? 'team' : 'ffa', players: l, state: 'end', ...(o.serie ? { series: { round: 1, done: false, last: o.won ? 0 : 1, nextAt: Date.now() + 9000, wins: { 0: 1, 1: 0 } } } : {}), ...(o.solo ? { quick: { kills: 5 } } : {}) };
  prof ||= { stats: { games: 0, wins: 0 } }; prof.stats ||= { games: 0, wins: 0 }; endGame({ win: o.empate ? null : o.won ? 0 : 1 }); if (o.premio) $('endPrize').textContent = o.premio; if (o.contesta) showContest('x', true); if (o.clipe) { $('clipBox').hidden = false; }
}`;
exports.fim = (p, o = {}) => p.evaluate(([f, o]) => __dentro('(' + f + ')')(o), [FIM, o]);
