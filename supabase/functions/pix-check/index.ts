// O jogador confere o próprio Pix (se o aviso da Peach atrasar).
// Com chave de teste, {simulate:true} marca o Pix de teste como pago.
import { admin, getUser, json, serve } from "../_shared/util.ts";
import { peach, peachTest, syncPix } from "../_shared/peach.ts";

serve(async (req) => {
  const user = await getUser(req);
  if (!user) return json({ error: "faça login" }, 401);
  const body = await req.json().catch(() => ({}));
  const db = admin();
  const { data: dep } = await db.from("deposits").select("id,user_id,provider_ref,local_amount,status,coins")
    .eq("id", String(body.deposit_id ?? "")).eq("user_id", user.id).eq("provider", "pix").maybeSingle();
  if (!dep || !dep.provider_ref) return json({ error: "depósito não encontrado" }, 404);
  if (dep.status === "paid") return json({ status: "pago", coins: dep.coins });
  if (body.simulate) {
    if (!peachTest()) return json({ error: "só no modo de teste" }, 403);
    await peach(`/pix/${encodeURIComponent(dep.provider_ref)}/pagar-teste`, { method: "POST" });
  }
  const status = await syncPix(db, dep);
  return json({ status, coins: dep.coins });
});
