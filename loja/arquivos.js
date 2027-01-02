// Onde está o arquivo de uma peça. As da NH são arquivos do site; as dos jogadores ("criador/<pedido>/...") ficam num depósito privado e só saem para quem pode ver.
const at = p => new URL(p, import.meta.url).href, guardado = new Map();
export function arquivo(p) {
  if (!p?.startsWith('criador/')) return Promise.resolve(p && at(p)); if (guardado.has(p)) return guardado.get(p);
  const r = (async () => { const C = window.NH_CONFIG, t = await window.NHW?.token?.() || C.supabaseAnonKey, q = await fetch(`${C.supabaseUrl}/storage/v1/object/authenticated/criador-pecas/${p.slice(8)}`, { headers: { apikey: C.supabaseAnonKey, authorization: 'Bearer ' + t } }); if (!q.ok) throw Error('arquivo da peça'); return URL.createObjectURL(await q.blob()); })();
  guardado.set(p, r); r.catch(() => guardado.delete(p)); return r;
}
/** Põe a miniatura na imagem; a de jogador chega um instante depois. */
export function miniatura(img, p) { if (!p) return img; if (p.startsWith('criador/')) arquivo(p).then(u => { img.src = u; }).catch(() => { img.alt = 'Imagem indisponível'; }); else img.src = at(p); return img; }
