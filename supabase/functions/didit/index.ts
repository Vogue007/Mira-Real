// Verificação de idade pela Didit. { action: "start" } devolve o endereço da verificação; { action: "check" } busca o resultado.
// O resultado vem sempre da API, com a chave: voltar para o site ou chamar esta função não aprova ninguém.
import { admin, env, getUser, json, serve, settings, siteUrl } from "../_shared/util.ts";
import { outcome, usable } from "../_shared/didit.ts";

const API = "https://verification.didit.me/v3";
async function didit(path: string, body?: unknown) {
  const r = await fetch(API + path, { method: body ? "POST" : "GET", headers: { "x-api-key": env("DIDIT_API_KEY"), "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  if (!r.ok) { console.error("didit", path.split("/")[1], r.status, [400, 403].includes(r.status) ? (await r.text()).slice(0, 300) : ""); throw new Error("A verificação está fora do ar agora. Tente de novo em alguns minutos."); }
  return await r.json();
}
// Fluxo usado: o de DIDIT_WORKFLOW_ID ou, sem ele, o primeiro da conta com documento, prova de vida e rosto (o padrão tem preferência).
async function workflow() {
  const id = Deno.env.get("DIDIT_WORKFLOW_ID"); if (id) return id;
  const list = (await didit("/workflows/?limit=100")).results ?? [], all = list.filter(usable), w = all.find((x: { is_default?: boolean }) => x.is_default) ?? all[0];
  if (!w) { console.error("didit: nenhum fluxo com documento, prova de vida e comparação do rosto. Recebidos:", list.length, JSON.stringify(list.slice(0, 10).map((x: Record<string, unknown>) => [x.status, x.features, x.is_archived, x.is_default, x.version, x.total_price, x.has_draft]))); throw new Error("A verificação ainda não está pronta. Tente de novo mais tarde."); }
  return w.workflow_id ?? w.uuid;
}

serve(async (req) => {
  const user = await getUser(req);
  if (!user) return json({ error: "faça login" }, 401);
  const body = await req.json().catch(() => ({})), db = admin();
  const run = async (fn: string, args: Record<string, unknown>) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message); return data; };
  if (body.action === "start") {
    await run("kyc_auto_can", { p_user: user.id });
    const s = await didit("/session/", { workflow_id: await workflow(), vendor_data: user.id, callback: `${siteUrl()}/?carteira=verificacao`, language: ["pt", "en", "es"].includes(body.lang) ? body.lang : undefined });
    if ((await settings()).real_money) { // chave de teste (sandbox) da Didit simula tudo: com dinheiro de verdade, ninguém chega a começar por ela
      const where = s.environment ?? (await didit(`/session/${s.session_id}/decision/`).catch(() => null))?.environment;
      console.log("didit: ambiente", where ?? "não informado"); if (where === "sandbox") throw new Error("A verificação ainda não está pronta. Tente de novo mais tarde.");
    }
    await run("kyc_auto_begin", { p_session: s.session_id, p_user: user.id });
    if (!/^https:\/\/([a-z0-9-]+\.)*didit\.me\//.test(s.url)) throw new Error("endereço de verificação inesperado");
    return json({ url: s.url });
  }
  if (body.action !== "check") return json({ error: "pedido inválido" }, 400);
  const { data: last, error } = await db.from("kyc_checks").select("id,status").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!last || !["pending", "review"].includes(last.status)) return json({ status: last?.status ?? null });
  const r = outcome(await didit(`/session/${last.id}/decision/`), user.id, (await settings()).real_money);
  return json({ status: await run("kyc_auto_result", { p_session: last.id, p_user: user.id, p_status: r.status, p_data: r.data ?? null }) });
});
