// Avisos (IPN) da CoinPayments: depósitos (ipn_type api) e saques (ipn_type withdrawal).
import { admin, json, serve } from "../_shared/util.ts";
import { readIpn } from "../_shared/coinpayments.ts";

serve(async (req) => {
  const f = await readIpn(req);
  if (!f) return json({ error: "assinatura" }, 401);
  const db = admin();
  const st = Number(f.status);

  if (f.ipn_type === "withdrawal") {
    const { data: w } = await db.from("withdrawals").select("id,status").eq("provider_ref", f.id).maybeSingle();
    if (!w || w.status !== "requested") return json({ ignored: true });
    if (st === 2) {
      const { error } = await db.rpc("admin_withdraw_paid", { p_id: w.id, p_e2e: f.txn_id || f.id });
      if (error) throw error;
    } else if (st < 0) {
      // Saque cancelado na CoinPayments: volta para a fila do admin, que pode reenviar ou recusar.
      await db.from("withdrawals").update({ provider_ref: null, note: `CoinPayments: ${f.status_text ?? "cancelado"}` }).eq("id", w.id);
    }
    return json({ ok: true });
  }

  const { data: dep } = await db.from("deposits").select("id,coins,fee,status,provider_ref")
    .eq("provider", "usdt").eq("provider_ref", f.txn_id).maybeSingle();
  if (!dep) return json({ ignored: true });
  if ((st >= 100 || st === 2) && f.currency1 === "USD" && Math.round(Number(f.amount1) * 100) >= Math.round((Number(dep.coins) + Number(dep.fee)) * 100)) {
    const { error } = await db.rpc("credit_deposit", { p_deposit: dep.id, p_provider_ref: f.txn_id });
    if (error) throw error;
  } else if (st < 0 && dep.status === "pending") {
    await db.from("deposits").update({ status: st === -1 ? "expired" : "failed" }).eq("id", dep.id);
  }
  return json({ ok: true });
});
