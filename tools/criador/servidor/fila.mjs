// Fila das roupas dos jogadores: pega um pedido por vez, avança uma etapa e devolve. Todo o estado fica no banco, então pode cair e voltar a qualquer momento.
// banco.rpc(nome, args); arquivos.ler(caminho), .endereco(caminho), .gravar(caminho, bytes, tipo), .apagar(lugar, caminho)
import { createHash } from 'node:crypto'; import sharp from 'sharp'; import { ErroProvedor, triangulos } from './provedores.mjs'; import { ModeloInvalido } from '../../avatar/servidor/montar.mjs';
export function criaFila({ banco, arquivos, provedores, site, diz = () => { } }) {
  async function etapa(j) {
    const P = provedores[j.provider]; if (!P) throw new ErroProvedor('provedor_desligado', { final: true }); const passo = (s, d) => banco.rpc('criador_passo', { p_id: j.id, p_lease: j.lease, p_status: s, p_data: d });
    if (!j.task) { // o provedor é chamado UMA vez por peça: a intenção fica gravada antes, e se a resposta se perder a fila só procura a tarefa. Não achou: devolve o valor à pessoa, nunca pede outra
      let id = null, espera = 5; if (j.sending) { id = await P.achar({ pedido: j.id, foto: j.photo.split('/').pop() }); if (!id) throw new ErroProvedor('sem_resposta', { espera: 20 }); diz(j.id, 'tarefa reencontrada'); }
      if (!id) { const foto = await (P.fotoPorEndereco ? arquivos.endereco(j.photo) : arquivos.ler(j.photo)); if (!await passo(j.status, { sending: true, hold: true })) return; let r; try { r = await P.criar(j, foto); } catch (e) { if (e.recusado) await passo(j.status, { sending: false, hold: true }); throw e; } id = r.id; espera = r.espera; } return passo('gerando', { task: id, wait: espera, progress: 5 }); }
    if (j.status !== 'montando') { const r = await P.modelo(j.task); return r.pronto ? passo('montando', { progress: 80 }) : passo('gerando', { progress: 5 + Math.round(r.progresso * .7), wait: r.espera }); }
    const { arquivos: A, relatorio } = P.pecas ? await P.pecas(j.task, j) : await (await import('./vestir.mjs')).vestir(await P.baixar(j.task), { site, tipo: j.tipo, caimento: j.caimento, tecido: j.tecido, nome: 'peca' }); if (!relatorio.ok) throw new ModeloInvalido('movimento'); if (!await passo('montando', { progress: 94, hold: true })) return;
    const foto = await sharp(await arquivos.ler(j.photo)).rotate().resize(480, 520, { fit: 'contain', background: '#2a1f16' }).jpeg({ quality: 82 }).toBuffer(); // sem os dados da câmera
    await Promise.all([['m.glb', A.m, 'model/gltf-binary'], ['f.glb', A.f, 'model/gltf-binary'], ['foto.jpg', foto, 'image/jpeg']].map(([n, b, t]) => arquivos.gravar(`${j.id}/${n}`, b, t)));
    const c = await banco.rpc('criador_pronto', { p_id: j.id, p_lease: j.lease, p_models: Object.fromEntries(['m', 'f'].map(k => [k, { sha256: createHash('sha256').update(A[k]).digest('hex'), tris: triangulos(A[k]), bytes: A[k].length }])), p_fit: relatorio.corpos }); diz(j.id, c ? 'pronta: ' + c : 'terminou antes');
  }
  async function limpa() { const l = await banco.rpc('criador_lixo', {}), feitos = []; for (const t of l) try { if (t.place === 'fotos' || t.place === 'pecas') await arquivos.apagar(t.place, t.path); else if (provedores[t.place]) await provedores[t.place].apagar(t.path); else continue; feitos.push(t.id); } catch (e) { diz(t.place, 'falta apagar: ' + (e.codigo || 'erro')); } if (feitos.length) await banco.rpc('criador_lixo_feito', { p_ids: feitos }); return feitos.length; }
  /** Uma volta. Devolve verdadeiro se fez alguma coisa. */
  async function volta() {
    const j = await banco.rpc('criador_pega', {}); if (j) try { await etapa(j); } catch (e) { const meu = e instanceof ErroProvedor || e instanceof ModeloInvalido, codigo = meu ? e.codigo : 'interno', r = await banco.rpc('criador_falha', { p_id: j.id, p_lease: j.lease, p_code: codigo, p_final: e instanceof ModeloInvalido || !!e.final, p_wait: e.espera ?? null }); diz(j.id, codigo, r); if (!meu) console.error('criador', j.id, e.name, e.message?.slice(0, 120)); } // nunca grava imagem, endereço assinado ou resposta do provedor no registro
    return await limpa() > 0 || !!j; }
  let viva = false, timer = null, agora = null; const roda = async () => { if (!viva) return; let f = false; try { f = await (agora = volta()); } catch (e) { console.error('fila do criador', e.name); } if (viva) timer = setTimeout(roda, f ? 150 : 1200); };
  return { volta, limpa, comecar() { if (!viva) { viva = true; roda(); } }, async parar() { viva = false; clearTimeout(timer); await agora?.catch?.(() => { }); } };
}
