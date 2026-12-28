// Depósito em USDT (rede TRON / TRC20) pela CoinPayments. O jogador recebe um endereço e o valor exato.
import { admin, buyFee, env, getUser, json, readCoins, serve } from "../_shared/util.ts";
import { cp, USDT } from "../_shared/coinpayments.ts";

serve(async (req) => {
  const user = await getUser(req);
  if (!user) return json({ error: "faça login" }, 401);
  const { coins, body, s } = await readCoins(req);
  if (!s.real_money) return json({ error: "pagamentos com dinheiro real estão desligados" }, 403);
  const { fee, total } = await buyFee(coins, body);
  const db = admin();
  const { data: dep, error } = await db.from("deposits")
    .insert({ user_id: user.id, provider: "usdt", coins, local_amount: total, currency: "USD", fx_rate: 1, test: false, fee })
    .select("id").single();
  if (error) throw error;
  let t;
  try {
    t = await cp("create_transaction", {
      amount: total,
      currency1: "USD",
      currency2: USDT(),
      buyer_email: user.email ?? "",
      item_name: `${coins} NeewCoins`,
      custom: dep.id,
      invoice: dep.id,
      ipn_url: `${env("SUPABASE_URL")}/functions/v1/usdt-webhook`,
    });
  } catch (e) {
    await db.from("deposits").update({ status: "failed" }).eq("id", dep.id);
    throw e;
  }
  await db.from("deposits").update({ provider_ref: String(t.txn_id) }).eq("id", dep.id);
  return json({
    deposit_id: dep.id, fee, total, address: t.address, amount: t.amount, network: "TRC20",
    expires_in: t.timeout, status_url: t.status_url, checkout_url: t.checkout_url, test: false,
  });
});
