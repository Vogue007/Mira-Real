// Cria uma sessão do Stripe Checkout para comprar NeewCoins (cobrança em USD).
import Stripe from "npm:stripe@17";
import { admin, buyFee, env, getUser, json, readCoins, serve, siteUrl } from "../_shared/util.ts";

serve(async (req) => {
  const user = await getUser(req);
  if (!user) return json({ error: "faça login" }, 401);
  const { coins, body, s } = await readCoins(req);
  const key = env("STRIPE_SECRET_KEY");
  const test = key.startsWith("sk_test_");
  if (!test && !s.real_money) return json({ error: "pagamentos com dinheiro real estão desligados" }, 403);
  const stripe = new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
  const { fee, total } = await buyFee(coins, body);
  const db = admin();
  const { data: dep, error } = await db.from("deposits")
    .insert({ user_id: user.id, provider: "stripe", coins, local_amount: total, fee, currency: "USD", fx_rate: 1, test })
    .select("id").single();
  if (error) throw error;
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer_email: user.email ?? undefined,
    client_reference_id: dep.id,
    metadata: { deposit_id: dep.id, user_id: user.id },
    line_items: [{
      quantity: 1,
      price_data: { currency: "usd", unit_amount: Math.round(total * 100), product_data: { name: `${coins} NeewCoins` } },
    }],
    success_url: `${siteUrl()}/?carteira=ok`,
    cancel_url: `${siteUrl()}/?carteira=cancelado`,
  });
  await db.from("deposits").update({ provider_ref: session.id }).eq("id", dep.id);
  return json({ url: session.url, test });
});
