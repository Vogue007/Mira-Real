// Campo de Honra: todos os números que o jogo pode querer mudar ficam aqui.
// A página e o servidor usam este mesmo arquivo. Mudou aqui: publique os dois juntos.
export const FIELD = Object.freeze({
  // Tamanho da arena pela quantidade de participantes no início da partida (o tamanho não muda quando alguém cai).
  tiers: Object.freeze([
    { players: 25, diameter: 164, ms: 5 * 60_000 },
    { players: 50, diameter: 232, ms: 7 * 60_000 },
    { players: 75, diameter: 284, ms: 8 * 60_000 },
    { players: 100, diameter: 330, ms: 10 * 60_000 },
  ].map(Object.freeze)),
  finalDiameter: 22, // confronto final, em metros
  // Curva da partida de 100 jogadores e 10 minutos: [minuto, diâmetro]. Partidas menores usam a mesma curva em escala.
  curve: Object.freeze([[0, 330], [1, 330], [2, 290], [3, 250], [4, 210], [5, 170], [6, 130], [7, 90], [8, 60], [9, 35], [9.5, 22], [10, 22]].map(Object.freeze)),
  // Final maior quando ainda há muita gente viva. Desligado: precisa ser testado à parte antes de ligar.
  crowdedFinal: Object.freeze({ enabled: false, decideAt: .8, survivors: 12, metersPerExtra: 1.5, maxDiameter: 40 }),
  // Empurrão. A barreira nunca tira vida.
  margin: .4,        // distância entre o centro do jogador e a barreira
  pushSpeed: 8,      // m/s, teto do empurrão para dentro (evita salto brusco)
  slideSpeed: 3.4,   // m/s, ao contornar um obstáculo
  stuckMs: 2500,     // preso por mais que isso: recuperação
  rescueHoldMs: 1200, // depois da recuperação, sem atirar por este tempo (para não virar vantagem)
  finalAt: .9,       // CONFRONTO FINAL (9:00 na partida de 10 minutos)
  warnDistance: 9,   // metros até a barreira para o aviso APROXIME-SE DO CENTRO
});
export const OBELISK = Object.freeze({ height: 12, base: 5, plaza: 14, clear: 13 }); // clear: raio sem nenhuma outra proteção
