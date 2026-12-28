// Gera uma cobrança Pix pelo PeachPag. O valor em reais usa a cotação PTAX do dia.
import { admin, buyFee, getUser, json, readCoins, serve, usdBrl } from "../_shared/util.ts";
import { peach, peachTest } from "../_shared/peach.ts";

serve(async (req) => {
  const user = await getUser(req);
  if (!user) return json({ error: "faça login" }, 401);
  const { coins, body, s } = await readCoins(req);
  const test = peachTest();
  if (!test && !s.real_money) return json({ error: "pagamentos com dinheiro real estão desligados" }, 403);
  const { fee, total } = await buyFee(coins, body);
  const rate = await usdBrl();
  const brl = Math.ceil(total * rate * 100) / 100;
  const maxBrl = Number(Deno.env.get("PIX_MAX_BRL") ?? "5000");
  if (brl > maxBrl) {
    return json({ error: `limite por Pix: R$ ${maxBrl.toFixed(2)} (até ${Math.floor(maxBrl / rate * coins / total)} NeewCoins)` }, 400);
  }
  const db = admin();
  const { data: dep, error } = await db.from("deposits")
    .insert({ user_id: user.id, provider: "pix", coins, local_amount: brl, currency: "BRL", fx_rate: rate, test, fee })
    .select("id").single();
  if (error) throw error;
  let p;
  try {
    p = await peach("/pix", {
      method: "POST",
      body: JSON.stringify({
        valor: Math.round(brl * 100),
        descricao: `${coins} NeewCoins`,
        pedido_id: dep.id,
        validade_segundos: 1800,
        comprador: { email: user.email },
      }),
    });
  } catch (e) {
    await db.from("deposits").update({ status: "failed" }).eq("id", dep.id);
    throw e;
  }
  await db.from("deposits").update({ provider_ref: p.id_pix }).eq("id", dep.id);
  return json({ deposit_id: dep.id, fee, total, brl, rate, qr: p.pix_copia_e_cola, qr_base64: p.qr_code_base64, expires: p.expira_em, test: !!p.teste || test });
});
