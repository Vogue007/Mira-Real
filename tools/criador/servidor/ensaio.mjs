// Uma criação de verdade no Meshy, sem tocar no banco: confere a chave, os campos da API e o encaixe antes de abrir o ateliê. GASTA 20 créditos a cada execução e chama o Meshy uma vez só.
// Uso: node criador/servidor/ensaio.mjs <endereço https da imagem> <tipo> <pasta de saída>   (MESHY_API_KEY e SITE no ambiente). TAREFA=<id> retoma uma tarefa já criada, sem gastar de novo.
import fs from 'node:fs'; import path from 'node:path'; import { provedorMeshy } from './provedores.mjs'; import { vestir } from './vestir.mjs';
const [, , url, tipo = 'camiseta', saida = '/tmp/ensaio'] = process.argv, E = process.env, dorme = s => new Promise(r => setTimeout(r, s * 1000)), P = provedorMeshy({ chave: E.MESHY_API_KEY });
try {
  const t0 = Date.now(), id = E.TAREFA || (await P.criar({}, url)).id; console.log('tarefa', id); let r;
  do { await dorme(8); try { r = await P.modelo(id); } catch (e) { if (e.final) throw e; r = null; } } while (!r?.pronto && Date.now() - t0 < 15 * 60e3);
  if (!r?.pronto) throw Error('passou de 15 minutos; retome com TAREFA=' + id);
  const glb = await P.baixar(id), { arquivos, relatorio } = await vestir(glb, { site: E.SITE, tipo }); fs.mkdirSync(saida, { recursive: true }); fs.writeFileSync(path.join(saida, 'original.glb'), glb); for (const k of ['m', 'f']) fs.writeFileSync(path.join(saida, k + '.glb'), arquivos[k]);
  const achada = await P.achar({ foto: url.split('/').pop() }); console.log(JSON.stringify({ ok: relatorio.ok, segundos: Math.round((Date.now() - t0) / 1000), bytes: { original: glb.length, m: arquivos.m.length, f: arquivos.f.length }, reencontra: achada === id })); process.exit(relatorio.ok ? 0 : 2);
} catch (e) { console.error('falhou:', e.codigo || e.name, e.codigo ? '' : e.message); process.exit(1); } // nunca imprime a chave nem a resposta do provedor
