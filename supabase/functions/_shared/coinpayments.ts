// Cliente da API da CoinPayments (versão 1, https://www.coinpayments.net/apidoc).
// Cada pedido vai como formulário e leva o cabeçalho HMAC: SHA-512 do corpo com a chave privada.
import { env, hmacHex, safeEqual } from "./util.ts";

export const USDT = () => Deno.env.get("CP_USDT_CODE") ?? "USDT.TRC20";

export async function cp(cmd: string, params: Record<string, string | number> = {}) {
  const form = new URLSearchParams({ version: "1", key: env("CP_PUBLIC_KEY"), cmd, format: "json" });
  for (const [k, v] of Object.entries(params)) form.set(k, String(v));
  const body = form.toString();
  const r = await fetch("https://www.coinpayments.net/api.php", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", HMAC: await hmacHex("SHA-512", env("CP_PRIVATE_KEY"), body) },
    body,
  });
  const j = await r.json().catch(() => null);
  if (!j || j.error !== "ok") throw new Error(`CoinPayments: ${j?.error ?? r.status}`);
  return j.result;
}

// Lê e confere um aviso (IPN) da CoinPayments. Devolve os campos ou null se a assinatura não bater.
export async function readIpn(req: Request) {
  const raw = await req.text();
  const sig = req.headers.get("HMAC") ?? req.headers.get("hmac") ?? "";
  const calc = await hmacHex("SHA-512", env("CP_IPN_SECRET"), raw);
  if (!sig || !safeEqual(calc, sig.toLowerCase())) return null;
  const f = Object.fromEntries(new URLSearchParams(raw));
  if (f.ipn_mode !== "hmac" || f.merchant !== env("CP_MERCHANT_ID")) return null;
  return f;
}
