// Admin envia um saque em USDT TRC20 pela CoinPayments. Com auto_confirm desligado,
// a CoinPayments ainda pede a confirmação por e-mail ao dono da conta antes de enviar.
import { admin, env, json, serve } from "../_shared/util.ts";
import { cp, USDT } from "../_shared/coinpayments.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

serve(async (req) => {
  const auth = req.headers.get("Authorization") ?? "";
  const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } } });
  const { data: isAdm } = await asUser.rpc("is_admin");
  if (isAdm !== true) return json({ error: "só admin" }, 403);
  const { id } = await req.json();
  const db = admin();
  const { data: w } = await db.from("withdrawals").select("*").eq("id", id).maybeSingle();
  if (!w || w.status !== "requested") return json({ error: "saque não está pendente" }, 400);
  if (w.key_type !== "usdt_trc20") return json({ error: "este saque é por Pix" }, 400);
  if (w.provider_ref) return json({ error: "já enviado à CoinPayments, aguardando confirmação" }, 400);
  const r = await cp("create_withdrawal", {
    amount: Number(w.coins), currency: USDT(), currency2: "USD", address: w.pix_key,
    auto_confirm: 0, ipn_url: `${env("SUPABASE_URL")}/functions/v1/usdt-webhook`, note: `NEEWHONOR saque ${w.id}`,
  });
  await db.from("withdrawals").update({ provider_ref: String(r.id), note: null }).eq("id", w.id);
  const { data: me } = await asUser.auth.getUser();
  await db.from("admin_log").insert({ admin_id: me.user?.id, admin_email: me.user?.email, action: "saque_usdt_enviado", target: w.id, details: { coinpayments: r.id } });
  return json({ ok: true, coinpayments_id: r.id, status: r.status, amount: r.amount });
});
