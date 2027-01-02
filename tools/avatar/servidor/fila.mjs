// Fila do Avatar Studio: pega um pedido por vez, avança uma etapa e devolve. Todo o estado fica no banco, então pode cair e voltar a qualquer momento.
// banco.rpc(nome, args), fotos.ler(caminho), fotos.endereco(caminho), modelos.gravar(caminho, bytes), apagar(lugar, caminho).
import { ErroProvedor } from './provedores.mjs'; import { montar, ModeloInvalido } from './montar.mjs';
export function criaFila({ banco, arquivos, provedores, site, diz = () => { } }) {
  async function etapa(j) {
    const P = provedores[j.provider]; if (!P) throw new ErroProvedor('provedor_desligado', { final: true }); const passo = (s, d) => banco.rpc('avatar_step', { p_id: j.id, p_lease: j.lease, p_status: s, p_data: d });
    // Antes de pedir ao provedor, grava a intenção. Se cair entre pedir e guardar o número, a volta procura a tarefa em vez de criar outra.
    const envia = async (qual, status, campo, manda) => { let id = null, espera = 5; if (j.sending === qual) { id = await P.achar(qual, { pedido: j.id, foto: j.photo?.split('/').pop(), modelo: j.task_model }); if (id) diz(j.id, 'tarefa reencontrada'); } if (!id) { if (!await passo(j.status, { sending: qual, hold: true })) return; const r = await manda(); id = r.id; espera = r.espera; } await passo(status, { [campo]: id, wait: espera, progress: qual === 'modelo' ? 5 : 60 }); };
    if (!j.task_model) return envia('modelo', 'gerando', 'task_model', async () => P.criar(j, j.photo ? await (P.fotoPorEndereco ? arquivos.endereco(j.photo) : arquivos.ler(j.photo)) : null));
    if (!j.task_rig) { const r = await P.modelo(j.task_model); if (!r.pronto) return passo('gerando', { progress: 5 + Math.round(r.progresso * .5), wait: r.espera }); return envia('ossos', 'ossos', 'task_rig', () => P.esqueleto(j.task_model)); }
    if (j.status !== 'montando') { const r = await P.ossos(j.task_rig); if (!r.pronto) return passo('ossos', { progress: 60 + Math.round(r.progresso * .2), wait: r.espera }); return passo('montando', { progress: 82 }); }
    const { arquivos: fs, relatorio } = await montar(await P.baixar(j.task_rig), { site, corpo: j.body }); if (!await passo('montando', { progress: 94, hold: true })) return;
    for (const [n, b] of Object.entries(fs)) await arquivos.gravar(`${j.id}/${n}`, b);
    const ok = await banco.rpc('avatar_ready', { p_id: j.id, p_lease: j.lease, p_files: Object.fromEntries(Object.entries(fs).map(([n, b]) => [n, b.length])), p_report: relatorio }); diz(j.id, ok ? 'pronto' : 'terminou antes');
  }
  async function limpa() { const l = await banco.rpc('avatar_trash_list', {}), feitos = []; for (const t of l) try { if (t.place === 'fotos' || t.place === 'modelos') await arquivos.apagar(t.place, t.path); else if (provedores[t.place]) await provedores[t.place].apagar(t.path); else continue; feitos.push(t.id); } catch (e) { diz(t.place, 'falta apagar: ' + (e.codigo || 'erro')); } if (feitos.length) await banco.rpc('avatar_trash_done', { p_ids: feitos }); return feitos.length; }
  /** Uma volta. Devolve verdadeiro se fez alguma coisa. */
  async function volta() {
    const j = await banco.rpc('avatar_claim', {}); let fez = !!j;
    if (j) try { await etapa(j); } catch (e) { const meu = e instanceof ErroProvedor || e instanceof ModeloInvalido, codigo = meu ? e.codigo : 'interno', r = await banco.rpc('avatar_fail', { p_id: j.id, p_lease: j.lease, p_code: codigo, p_final: e instanceof ModeloInvalido || !!e.final, p_wait: e.espera ?? null }); diz(j.id, codigo, r); if (!meu) console.error('avatar', j.id, e.name); } // nunca grava foto, endereço assinado ou resposta do provedor no registro
    return await limpa() > 0 || fez;
  }
  let viva = false, timer = null, agora = null; const roda = async () => { if (!viva) return; let f = false; try { f = await (agora = volta()); } catch (e) { console.error('fila do avatar', e.name); } if (viva) timer = setTimeout(roda, f ? 150 : 1200); };
  return { volta, limpa, comecar() { if (!viva) { viva = true; roda(); } }, async parar() { viva = false; clearTimeout(timer); await agora?.catch?.(() => { }); } };
}
