// Tempos da pista. Os do aparelho ficam sempre guardados aqui; o ranking de todos vem do banco (pista_*) quando ele está ligado e a pessoa entrou na conta.
import { VERSAO } from './tracado.js?v=1';
const K = 'nh_pista_' + VERSAO, le = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } }, poe = v => { try { localStorage.setItem(K, JSON.stringify(v)); } catch {} }, W = () => window.NHW;
export const MEDALHAS = [['Ouro', 56, '#ffcf5a'], ['Prata', 62, '#d5dae0'], ['Bronze', 72, '#d9925a']], medalha = s => MEDALHAS.find(m => s <= m[1]) || null;
export const tempo = s => { const ms = Math.floor(s * 1000 + 1e-6), m = Math.floor(ms / 60000); return `${m}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`; };
export function criaRanking({ online = false } = {}) {
  let senha = null; const logado = () => !!W()?.user, liga = () => online && !!W()?.aff;
  return {
    get meus() { return le().voltas || []; }, get melhor() { return le().melhor || null; }, liga, logado,
    // a senha da volta nasce no banco na hora da largada: o relógio de lá confere se a volta durou o que o aparelho diz
    async largada() { senha = null; if (!liga() || !logado()) return; const p = senha = W().aff('pista_start', { p_versao: VERSAO }); p.catch(() => { if (senha === p) senha = null; }); /* ranking fechado ou sem internet: a volta vale só no aparelho */ },
    guarda(volta, setores) { const v = le(), t = { t: Math.floor(volta * 1000 + 1e-6) / 1000, em: Date.now() }, recorde = !v.melhor || t.t < v.melhor.t; v.voltas = [...(v.voltas || []), t].sort((a, b) => a.t - b.t).slice(0, 10); if (recorde) v.melhor = { t: t.t, s: setores.map(x => +x.toFixed(3)) }; poe(v); return { recorde, lugar: v.voltas.indexOf(t) + 1, em: t.em }; },
    async envia(volta, setores) { const s = senha; senha = null; if (!s) return null; const id = await s; return W().aff('pista_finish', { p_run: id, p_ms: Math.floor(volta * 1000 + 1e-6), p_setores: setores.slice(0, 2).map(x => Math.floor(x * 1000)) }); },
    async todos() { return liga() ? W().aff('pista_ranking', { p_versao: VERSAO }) : null; },
  };
}
