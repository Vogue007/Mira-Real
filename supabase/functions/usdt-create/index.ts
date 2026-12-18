// Depósito em USDT (rede TRON / TRC20) pelo NOWPayments, que cuida da custódia e da conversão.
// NOWPAYMENTS_SANDBOX=true usa o ambiente de testes.
import { admin, env, getUser, json, readCoins, serve } from "../_shared/util.ts";

serve(async (req) => {
  const user = await getUser(req);
  if (!user) return json({ error: "faça login" }, 401);
  const { coins, s } = await readCoins(req);
  const test = (Deno.env.get("NOWPAYMENTS_SANDBOX") ?? "true") !== "false";
  if (!test && !s.real_money) return json({ error: "pagamentos com dinheiro real estão desligados" }, 403);
  const base = test ? "https://api-sandbox.nowpayments.io" : "https://api.nowpayments.io";
  const db = admin();
  const { data: dep, error } = await db.from("deposits")
    .insert({ user_id: user.id, provider: "usdt", coins, local_amount: coins, currency: "USDT", fx_rate: 1, test })
    .select("id").single();
  if (error) throw error;
  const r = await fetch(`${base}/v1/payment`, {
    method: "POST",
    headers: { "x-api-key": env("NOWPAYMENTS_API_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({
      price_amount: coins,
      price_currency: "usd",
      pay_currency: "usdttrc20",
      order_id: dep.id,
      order_description: `${coins} NeewCoins`,
      ipn_callback_url: `${env("SUPABASE_URL")}/functions/v1/usdt-webhook`,
    }),
  });
  const p = await r.json();
  if (!r.ok) throw new Error(p?.message ?? "erro ao gerar endereço USDT");
  await db.from("deposits").update({ provider_ref: String(p.payment_id) }).eq("id", dep.id);
  return json({ address: p.pay_address, amount: p.pay_amount, network: "TRC20", test });
});
