// Aviso do PeachPag (eventos venda.paga etc). Não confiamos no corpo:
// consultamos o Pix na API da Peach com a nossa chave antes de creditar.
import { admin, json, serve } from "../_shared/util.ts";
import { syncPix } from "../_shared/peach.ts";

serve(async (req) => {
  const body = await req.json().catch(() => ({}));
  const idPix = String(body?.dados?.venda?.id_pix ?? "");
  if (!idPix) return json({ ignored: true });
  const db = admin();
  const { data: dep } = await db.from("deposits").select("id,provider_ref,local_amount,status")
    .eq("provider", "pix").eq("provider_ref", idPix).maybeSingle();
  if (!dep) return json({ ignored: true });
  const status = await syncPix(db, dep);
  return json({ ok: true, status });
});
