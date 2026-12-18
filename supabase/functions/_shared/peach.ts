// Cliente da API Pix do PeachPag (https://peachpag.com/docs/api). Valores sempre em centavos.
import { env } from "./util.ts";

const BASE = Deno.env.get("PEACH_BASE_URL") ?? "https://peachpag.com/api/v1";

export const peachTest = () => env("PEACH_API_KEY").startsWith("peach_test_");

export async function peach(path: string, init: RequestInit = {}) {
  const r = await fetch(BASE + path, {
    ...init,
    headers: { Authorization: `Bearer ${env("PEACH_API_KEY")}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = body?.erro;
    let msg = e?.mensagem ?? `PeachPag respondeu ${r.status}`;
    if (e?.codigo === "limite_temporario" && e?.valor_maximo) msg += ` (máximo agora: R$ ${(e.valor_maximo / 100).toFixed(2)})`;
    throw new Error(msg);
  }
  return body;
}

// Confere um Pix na Peach e credita o depósito se estiver pago. Devolve o status da Peach.
// deno-lint-ignore no-explicit-any
export async function syncPix(db: any, dep: { id: string; provider_ref: string; local_amount: number; status: string }) {
  const p = await peach(`/pix/${encodeURIComponent(dep.provider_ref)}`);
  if (p.status === "pago" && Number(p.valor) >= Math.round(Number(dep.local_amount) * 100)) {
    const { error } = await db.rpc("credit_deposit", { p_deposit: dep.id, p_provider_ref: dep.provider_ref });
    if (error) throw error;
  } else if ((p.status === "expirado" || p.status === "reembolsado") && dep.status === "pending") {
    await db.from("deposits").update({ status: p.status === "expirado" ? "expired" : "failed" }).eq("id", dep.id);
  }
  return p.status as string;
}
