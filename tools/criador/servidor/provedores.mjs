// Quem transforma a imagem em roupa. Todo provedor tem a mesma forma, e a fila não sabe qual está em uso:
//   criar(pedido, imagem) -> { id, espera }   modelo(id) -> { pronto, progresso, espera }   achar(pista) -> id | null   apagar(id)
//   e um dos dois finais: pecas(id, pedido) -> { arquivos: {m,f}, relatorio } já vestidas, ou baixar(id) -> Buffer de um .glb solto, que passa por vestir.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import sharp from 'sharp';
import { ErroProvedor } from '../../avatar/servidor/provedores.mjs'; import { LADO, SAIDA, leMapa, pinta, trocaTextura, triangulos } from './estampa.js';
export { ErroProvedor }; const MOLDES = path.join(path.dirname(fileURLToPath(import.meta.url)), '../moldes');
const BOM = { ok: true }, FIT = { walk: BOM, run: BOM, dance: BOM, sit: BOM };

/** Provedor de teste: nada sai do computador e nenhum crédito é gasto. Pinta a imagem da pessoa num molde nosso do tipo escolhido. */
export function provedorTeste({ ritmo = 1200, falhar = {} } = {}) {
  const T = new Map(); let n = 0; const quebra = o => { const f = falhar[o]; if (!f || (f.vezes != null && f.vezes-- <= 0)) return; throw Object.assign(new ErroProvedor(f.codigo, f), { recusado: f.recusado }); };
  return { nome: 'teste', falhar,
    async criar(p, foto) { quebra('criar'); const id = `teste-${Date.now()}-${++n}`; T.set(id, { em: Date.now(), foto, pedido: p.id }); return { id, espera: ritmo / 1000 }; },
    async modelo(id) { quebra('modelo'); const t = T.get(id); if (!t) throw new ErroProvedor('tarefa_sumiu', { final: true }); const p = Math.min(1, (Date.now() - t.em) / (ritmo * 3)); return { pronto: p >= 1, progresso: Math.round(p * 100), espera: ritmo / 1000 }; },
    async pecas(id, p) {
      quebra('pecas'); let r; try { r = await sharp(T.get(id).foto).resize(768, 768, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); } catch { throw new ErroProvedor('imagem', { final: true }); }
      const cor = pinta(await leMapa(fs.readFileSync(path.join(MOLDES, p.tipo + '.mapa'))), { data: r.data, w: r.info.width, h: r.info.height }), im = await sharp(cor, { raw: { width: SAIDA, height: SAIDA, channels: 4 } }).removeAlpha().webp({ quality: 88 }).toBuffer();
      return { arquivos: Object.fromEntries(['m', 'f'].map(c => [c, trocaTextura(new Uint8Array(fs.readFileSync(path.join(MOLDES, `${p.tipo}.${c}.glb`))), im, 'image/webp')])), relatorio: { ok: true, teste: true, corpos: { m: FIT, f: FIT } } }; },
    async achar(p) { for (const [id, t] of T) if (t.pedido === p.pedido) return id; return null; }, async apagar(id) { T.delete(id); } };
}

/** Meshy, API v2. DESLIGADO por padrão: só existe com CRIADOR_MESHY=sim e MESHY_API_KEY no ambiente do servidor. Cada peça gasta 20 créditos com esta combinação (medido em 02/01/2027). */
export function provedorMeshy({ chave, buscar = fetch, base = 'https://api.meshy.ai/openapi/v2', modelo = 'meshy-smart-topology-latest', textura = 'meshy-n1', prazo = 30000 } = {}) {
  if (!chave) throw Error('sem MESHY_API_KEY'); const so = n => (r => Number.isFinite(r) && r > 0 ? r : null)(Number(n));
  async function api(metodo, rota, corpo) {
    let r; try { r = await buscar(base + rota, { method: metodo, signal: AbortSignal.timeout(prazo), redirect: 'error', headers: { authorization: 'Bearer ' + chave, ...(corpo ? { 'content-type': 'application/json' } : {}) }, body: corpo && JSON.stringify(corpo) }); } catch { throw new ErroProvedor('rede'); }
    const espera = so(r.headers.get('retry-after')), d = await r.json().catch(() => null); if (r.ok) return { d, espera }; const c = String(d?.code || d?.error?.code || '').slice(0, 40);
    if (r.status === 404 && metodo === 'DELETE') return { d: null }; if (r.status === 429 || r.status === 409) throw Object.assign(new ErroProvedor(r.status === 429 ? 'ocupado' : 'em_andamento', { espera: espera || (r.status === 429 ? 30 : 60) }), { recusado: true }); /* recusado: nada foi criado, pode pedir de novo */ if (r.status >= 500) throw new ErroProvedor('ocupado', { espera: espera || 30 });
    if (/^moderation/.test(c)) throw new ErroProvedor('imagem_recusada', { final: true }); if ([401, 402, 403].includes(r.status)) throw new ErroProvedor('conta_do_provedor', { final: true }); throw new ErroProvedor('pedido_invalido', { final: true }); }
  const ve = async id => { const { d, espera } = await api('GET', '/tasks/' + encodeURIComponent(id)); if (d.status === 'FAILED' || d.status === 'CANCELED') throw new ErroProvedor(/moderation|refused/.test(String(d.task_error?.code || d.task_error?.type || '')) ? 'imagem_recusada' : 'provedor_falhou', { final: true }); return { pronto: d.status === 'SUCCEEDED', progresso: d.progress || 0, espera: espera || 5, saida: d.output }; };
  return { nome: 'meshy', fotoPorEndereco: true,
    async criar(p, foto) { const { d, espera } = await api('POST', '/image-to-3d', { image_url: foto, ai_model: modelo, topology: 'quad', should_texture: true, texture_model: textura, target_formats: ['glb'], moderation: true }); if (!d?.id) throw new ErroProvedor('resposta', { final: true }); return { id: d.id, espera: espera || 5 }; },
    modelo: ve,
    async baixar(id) { const { saida } = await ve(id), u = saida?.model_urls?.glb || saida?.model_glb_url || saida?.glb_url; if (!/^https:\/\//.test(u || '')) throw new ErroProvedor('resposta', { final: true }); let r; try { r = await buscar(u, { signal: AbortSignal.timeout(90000) }); } catch { throw new ErroProvedor('rede'); } if (!r.ok) throw new ErroProvedor('rede'); if (Number(r.headers.get('content-length')) > 60e6) throw new ErroProvedor('pesado', { final: true }); return Buffer.from(await r.arrayBuffer()); },
    async achar(p) { const { d } = await api('GET', '/tasks?type=image-to-3d&page_size=100'); return d?.data?.find(t => p.foto && String(t.input?.image_url || '').includes(p.foto))?.id || null; },
    apagar: id => api('DELETE', '/tasks/' + encodeURIComponent(id)) };
}
export { triangulos, LADO };
