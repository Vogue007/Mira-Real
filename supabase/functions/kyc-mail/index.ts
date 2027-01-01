// Envia os avisos da verificação 18+ pela Resend. Quem chama é o próprio banco (kyc_mail_tick, a cada minuto, só quando há o que fazer).
// Antes, consulta na Didit as verificações abertas: quem terminou lá e não voltou ao jogo também recebe o resultado.
import { admin, env, json, serve, settings, siteUrl } from "../_shared/util.ts";
import { outcome } from "../_shared/didit.ts";
import { kycMail } from "../_shared/kyc-mail.ts";

serve(async (req) => {
  const db = admin();
  const run = async (fn: string, args: Record<string, unknown>) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(`${fn}: ${error.message}`); return data; };
  if (!await run("kyc_mail_auth", { p_token: req.headers.get("x-kyc-mail") ?? "" })) return json({ error: "acesso negado" }, 401);
  const out = { polled: 0, sent: 0, errors: 0 };

  const open = await run("kyc_poll_take", { p_limit: 5 }) as { id: string; user_id: string }[];
  if (open.length) {
    const live = (await settings()).real_money;
    for (const c of open) try {
      const r = await fetch(`https://verification.didit.me/v3/session/${c.id}/decision/`, { headers: { "x-api-key": env("DIDIT_API_KEY") }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`didit ${r.status}`);
      const d = outcome(await r.json(), c.user_id, live);
      await run("kyc_auto_result", { p_session: c.id, p_user: c.user_id, p_status: d.status, p_data: d.data ?? null }); out.polled++;
    } catch (e) { out.errors++; console.error("kyc-mail consulta", c.id, e instanceof Error ? e.message : e); }
  }

  const key = env("RESEND_API_KEY"), from = Deno.env.get("MAIL_FROM") ?? "NEEWHONOR <noreply@mail.neewhonor.com>"; // sem a chave, para aqui e a fila espera intacta
  for (const m of await run("kyc_mail_take", { p_limit: 5 })) try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `kyc-${m.id}` }, // tentar de novo não manda duas vezes
      body: JSON.stringify({ from, to: [m.email], ...kycMail(m, siteUrl()) }) });
    const b = await r.json().catch(() => ({}));
    if (r.ok) { await run("kyc_mail_done", { p_id: m.id, p_provider: b.id ?? null }); out.sent++; continue; }
    out.errors++; console.error("kyc-mail envio", m.id, r.status, b.name); // sem o endereço no log
    await run("kyc_mail_done", { p_id: m.id, p_provider: null, p_error: `${r.status} ${b.name ?? ""}`.trim(), p_final: r.status === 400 || r.status === 422 });
  } catch (e) { out.errors++; console.error("kyc-mail envio", m.id, e instanceof Error ? e.message : e); }
  return json(out);
});
