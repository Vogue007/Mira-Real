// Aviso do Mercado Pago. Não confiamos no corpo: buscamos o pagamento na API com nosso token.
import { admin, env, hmacHex, json, safeEqual, serve } from "../_shared/util.ts";

serve(async (req) => {
  const url = new URL(req.url);
  const body = await req.json().catch(() => ({}));
  const id = String(url.searchParams.get("data.id") ?? body?.data?.id ?? "");
  const type = url.searchParams.get("type") ?? body?.type;
  if (!id || type !== "payment") return json({ ignored: true });

  const secret = Deno.env.get("MP_WEBHOOK_SECRET");
  if (secret) { // assinatura x-signature: ts=...,v1=...
    const parts = Object.fromEntries((req.headers.get("x-signature") ?? "").split(",").map((s) => s.trim().split("=")));
    const manifest = `id:${id.toLowerCase()};request-id:${req.headers.get("x-request-id") ?? ""};ts:${parts.ts};`;
    if (!parts.v1 || !safeEqual(await hmacHex("SHA-256", secret, manifest), parts.v1)) return json({ error: "assinatura" }, 401);
  }

  const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${env("MP_ACCESS_TOKEN")}` },
  });
  const p = await r.json();
  if (!r.ok) throw new Error("pagamento não encontrado");
  const db = admin();
  const { data: dep } = await db.from("deposits").select("id,local_amount,status").eq("id", p.external_reference).maybeSingle();
  if (!dep) return json({ ignored: true });
  if (p.status === "approved" && Number(p.transaction_amount) >= Number(dep.local_amount)) {
    const { error } = await db.rpc("credit_deposit", { p_deposit: dep.id, p_provider_ref: String(p.id) });
    if (error) throw error;
  } else if (["rejected", "cancelled", "expired"].includes(p.status) && dep.status === "pending") {
    await db.from("deposits").update({ status: p.status === "expired" ? "expired" : "failed" }).eq("id", dep.id);
  }
  return json({ ok: true });
});
