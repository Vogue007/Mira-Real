// IPN do NOWPayments: assinatura HMAC-SHA512 do JSON com as chaves em ordem alfabética.
import { admin, env, hmacHex, json, safeEqual, serve } from "../_shared/util.ts";

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object")
    return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]));
  return v;
}

serve(async (req) => {
  const body = await req.json();
  const sig = req.headers.get("x-nowpayments-sig") ?? "";
  const calc = await hmacHex("SHA-512", env("NOWPAYMENTS_IPN_SECRET"), JSON.stringify(sortKeys(body)));
  if (!safeEqual(calc, sig)) return json({ error: "assinatura" }, 401);
  const db = admin();
  const { data: dep } = await db.from("deposits").select("id,coins,status").eq("id", body.order_id).maybeSingle();
  if (!dep) return json({ ignored: true });
  if (body.payment_status === "finished" && Number(body.price_amount) >= Number(dep.coins)) {
    const { error } = await db.rpc("credit_deposit", { p_deposit: dep.id, p_provider_ref: String(body.payment_id) });
    if (error) throw error;
  } else if (["failed", "expired", "refunded"].includes(body.payment_status) && dep.status === "pending") {
    await db.from("deposits").update({ status: body.payment_status === "expired" ? "expired" : "failed" }).eq("id", dep.id);
  }
  return json({ ok: true });
});
