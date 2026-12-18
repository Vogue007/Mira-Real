// Gera uma cobrança Pix pelo Mercado Pago. O valor em reais usa a cotação PTAX do dia.
import { admin, env, getUser, json, readCoins, serve, usdBrl } from "../_shared/util.ts";

serve(async (req) => {
  const user = await getUser(req);
  if (!user) return json({ error: "faça login" }, 401);
  const { coins, s } = await readCoins(req);
  const rate = await usdBrl();
  const brl = Math.ceil(coins * rate * 100) / 100;
  const token = env("MP_ACCESS_TOKEN");
  const test = token.startsWith("TEST-");
  if (!test && !s.real_money) return json({ error: "pagamentos com dinheiro real estão desligados" }, 403);
  const db = admin();
  const { data: dep, error } = await db.from("deposits")
    .insert({ user_id: user.id, provider: "pix", coins, local_amount: brl, currency: "BRL", fx_rate: rate, test })
    .select("id").single();
  if (error) throw error;
  const r = await fetch("https://api.mercadopago.com/v1/payments", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-Idempotency-Key": dep.id },
    body: JSON.stringify({
      transaction_amount: brl,
      description: `${coins} NeewCoins`,
      payment_method_id: "pix",
      external_reference: dep.id,
      notification_url: `${env("SUPABASE_URL")}/functions/v1/pix-webhook`,
      date_of_expiration: new Date(Date.now() + 30 * 60e3).toISOString().replace("Z", "-00:00"),
      payer: { email: user.email },
    }),
  });
  const p = await r.json();
  if (!r.ok) throw new Error(p?.message ?? "erro ao gerar Pix");
  await db.from("deposits").update({ provider_ref: String(p.id) }).eq("id", dep.id);
  const td = p.point_of_interaction?.transaction_data ?? {};
  return json({ brl, rate, qr: td.qr_code, qr_base64: td.qr_code_base64, test });
});
