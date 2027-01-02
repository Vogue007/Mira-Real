// Quem transforma a foto em modelo. Todo provedor tem a mesma forma, e a fila não sabe qual está em uso:
//   criar(pedido, foto) -> { id, espera }          começa a gerar
//   modelo(id) / ossos(id) -> { pronto, progresso, espera }   consulta
//   esqueleto(idModelo) -> { id, espera }          pede os ossos
//   baixar(idOssos) -> Buffer do .glb              resultado
//   achar(etapa, pista) -> id | null               depois de uma queda, procura a tarefa que já tinha sido criada, para não pagar duas vezes
//   apagar(id)                                     apaga no provedor
import fs from 'node:fs'; import path from 'node:path';
export class ErroProvedor extends Error { constructor(codigo, { final = false, espera = null } = {}) { super(codigo); this.codigo = codigo; this.final = final; this.espera = espera; } }

/** Provedor de teste: nada sai do computador. Entrega um dos modelos de exemplo autorizados (Microsoft Rocketbox, MIT), no formato que o Meshy devolve. */
export function provedorTeste({ pasta, ritmo = 1500, falhar = {} } = {}) {
  const tarefas = new Map(); let n = 0; const exemplos = JSON.parse(fs.readFileSync(path.join(pasta, 'exemplos.json'), 'utf8')), nova = (tipo, d) => { const id = `teste-${tipo}-${Date.now()}-${++n}`; tarefas.set(id, { tipo, em: Date.now(), ...d }); return { id, espera: ritmo / 1000 }; };
  const ve = id => { const t = tarefas.get(id); if (!t) throw new ErroProvedor('tarefa_sumiu', { final: true }); const p = Math.min(1, (Date.now() - t.em) / (ritmo * (t.tipo === 'modelo' ? 4 : 2))); return { pronto: p >= 1, progresso: Math.round(p * 100), espera: ritmo / 1000 }; };
  const quebra = onde => { const f = falhar[onde]; if (!f) return; if (f.vezes != null && f.vezes-- <= 0) return; throw new ErroProvedor(f.codigo, f); };
  return { nome: 'teste', tarefas, falhar,
    async criar(p, foto) { quebra('criar'); const s = p.sample || exemplos.find(e => e.corpo === p.body).id, e = exemplos.find(x => x.id === s); if (!e) throw new ErroProvedor('exemplo', { final: true }); if (p.photo && !foto?.length) throw new ErroProvedor('foto', { final: true }); return nova('modelo', { arquivo: e.arquivo, pista: p.id }); },
    async modelo(id) { quebra('modelo'); return ve(id); },
    async esqueleto(id) { quebra('esqueleto'); return nova('ossos', { arquivo: tarefas.get(id)?.arquivo, pista: id }); },
    async ossos(id) { quebra('ossos'); return ve(id); },
    async baixar(id) { quebra('baixar'); if (falhar.arquivo) return Buffer.from(falhar.arquivo); return fs.readFileSync(path.join(pasta, tarefas.get(id).arquivo)); },
    async achar(etapa, pista) { for (const [id, t] of tarefas) if (t.tipo === (etapa === 'modelo' ? 'modelo' : 'ossos') && (t.pista === pista.pedido || t.pista === pista.modelo)) return id; return null; },
    async apagar(id) { tarefas.delete(id); } };
}

// Modelo escolhido pelo dono em 02/01/2027, comparando os dois com a mesma foto: o meshy-t2.5 não deixa o rosto parecido. Custo: 35 créditos por criação (20 malha, 10 textura, 5 ossos).
/** Meshy, API v2 (docs.meshy.ai/api/v2, conferida em 01/01/2027; a v1 deixa de funcionar em 15/03/2027). DESLIGADO por padrão: só existe com AVATAR_MESHY=sim e MESHY_API_KEY no ambiente do servidor. */
export function provedorMeshy({ chave, buscar = fetch, base = 'https://api.meshy.ai/openapi/v2', modelo = 'meshy-7.5', textura = 'meshy-7', prazo = 30000 } = {}) {
  if (!chave) throw Error('sem MESHY_API_KEY'); const so = n => (r => Number.isFinite(r) && r > 0 ? r : null)(Number(n));
  async function api(metodo, rota, corpo) {
    let r; try { r = await buscar(base + rota, { method: metodo, signal: AbortSignal.timeout(prazo), redirect: 'error', headers: { authorization: 'Bearer ' + chave, ...(corpo ? { 'content-type': 'application/json' } : {}) }, body: corpo && JSON.stringify(corpo) }); } catch { throw new ErroProvedor('rede'); }
    const espera = so(r.headers.get('retry-after')), d = await r.json().catch(() => null); if (r.ok) return { d, espera }; const c = String(d?.code || d?.error?.code || '').slice(0, 40);
    if (r.status === 404 && metodo === 'DELETE') return { d: null }; if (r.status === 429 || r.status >= 500) throw new ErroProvedor('ocupado', { espera: espera || 30 }); if (r.status === 409) throw new ErroProvedor('em_andamento', { espera: 60 });
    if (/^moderation/.test(c)) throw new ErroProvedor('foto_recusada', { final: true }); if (r.status === 401 || r.status === 402 || r.status === 403) throw new ErroProvedor('conta_do_provedor', { final: true }); throw new ErroProvedor(r.status === 422 ? 'nao_e_pessoa' : 'pedido_invalido', { final: true });
  }
  const FALHA = { moderation_blocked: 'foto_recusada', model_not_riggable: 'nao_e_pessoa', image_too_complex: 'foto_dificil', provider_content_refused: 'foto_recusada' };
  const ve = async id => { const { d, espera } = await api('GET', '/tasks/' + encodeURIComponent(id)); if (d.status === 'FAILED' || d.status === 'CANCELED') { const e = d.task_error || {}, c = e.code || e.type || ''; throw new ErroProvedor(FALHA[c] || FALHA[e.type] || (/^moderation_blocked/.test(c) ? 'foto_recusada' : 'provedor_falhou'), { final: true }); } return { pronto: d.status === 'SUCCEEDED', progresso: d.progress || 0, espera: espera || 5, saida: d.output }; };
  const cria = async (rota, corpo) => { const { d, espera } = await api('POST', rota, corpo); if (!d?.id) throw new ErroProvedor('resposta', { final: true }); return { id: d.id, espera: espera || 5 }; };
  return { nome: 'meshy', fotoPorEndereco: true,
    // foto: endereço assinado, curto e privado. O nome do arquivo nele permite achar a tarefa depois de uma queda
    criar: (p, foto) => cria('/image-to-3d', { image_url: foto, ai_model: modelo, should_remesh: true, topology: 'triangle', target_polycount: 80000, pose_mode: 'a-pose', should_texture: true, texture_model: textura, texture_resolution: '4k', target_formats: ['glb'], moderation: true }),
    modelo: ve, ossos: ve, esqueleto: id => cria('/rigging', { input_task_id: id, animation_type: 'biped', skeleton_template: 'mixamo', height_meters: 1.75 }),
    async baixar(id) { const { saida } = await ve(id), u = saida?.rigged_character_glb_url; if (!/^https:\/\//.test(u || '')) throw new ErroProvedor('resposta', { final: true }); let r; try { r = await buscar(u, { signal: AbortSignal.timeout(90000) }); } catch { throw new ErroProvedor('rede'); } if (!r.ok) throw new ErroProvedor('rede'); if (Number(r.headers.get('content-length')) > 60e6) throw new ErroProvedor('pesado', { final: true }); return Buffer.from(await r.arrayBuffer()); },
    async achar(etapa, pista) { const { d } = await api('GET', `/tasks?type=${etapa === 'modelo' ? 'image-to-3d' : 'rig'}&page_size=100`); return d?.data?.find(t => etapa === 'modelo' ? pista.foto && String(t.input?.image_url || '').includes(pista.foto) : t.input?.input_task_id === pista.modelo)?.id || null; },
    apagar: id => api('DELETE', '/tasks/' + encodeURIComponent(id)) };
}
