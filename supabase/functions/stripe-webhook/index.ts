// Recebe o aviso do Stripe e credita as NeewCoins quando o pagamento é concluído.
import Stripe from "npm:stripe@17";
import { admin, env, json, serve } from "../_shared/util.ts";

serve(async (req) => {
  const stripe = new Stripe(env("STRIPE_SECRET_KEY"), { httpClient: Stripe.createFetchHttpClient() });
  const sig = req.headers.get("stripe-signature") ?? "";
  const body = await req.text();
  const event = await stripe.webhooks.constructEventAsync(body, sig, env("STRIPE_WEBHOOK_SECRET"), undefined,
    Stripe.createSubtleCryptoProvider());
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const s = event.data.object as Stripe.Checkout.Session;
    if (s.payment_status === "paid" && s.metadata?.deposit_id) {
      const { data: dep } = await admin().from("deposits").select("coins, fee").eq("id", s.metadata.deposit_id).single();
      if (dep && Math.round((Number(dep.coins) + Number(dep.fee)) * 100) === s.amount_total) {
        const { error } = await admin().rpc("credit_deposit", { p_deposit: s.metadata.deposit_id, p_provider_ref: s.id });
        if (error) throw error;
      }
    }
  }
  return json({ received: true });
});
