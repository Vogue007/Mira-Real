// Utilitários das Edge Functions da carteira NEEWHONOR.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

export function env(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`variável ${name} não configurada`);
  return v;
}

export const admin = (): SupabaseClient =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

// Usuário logado a partir do header Authorization (JWT do Supabase Auth).
export async function getUser(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

export async function settings() {
  const { data, error } = await admin().from("settings").select("*").single();
  if (error) throw error;
  return data as { real_money: boolean; min_deposit: number; max_deposit: number };
}

// Valida o valor pedido em NeewCoins (1 NC = 1 USD), com 2 casas.
export async function readCoins(req: Request) {
  const body = await req.json().catch(() => ({}));
  const coins = Math.round(Number(body.coins) * 100) / 100;
  const s = await settings();
  if (!Number.isFinite(coins) || coins < s.min_deposit || coins > s.max_deposit)
    throw new Error(`valor deve ficar entre ${s.min_deposit} e ${s.max_deposit} NeewCoins`);
  return { coins, body, s };
}

// Taxa da compra (settings.buy_fee), somada ao valor dos NC. A página manda a taxa que mostrou: se for outra, nada é cobrado.
export async function buyFee(coins: number, body: { fee?: unknown }) {
  const { data, error } = await admin().from("settings").select("buy_fee").single();
  if (error) throw error;
  const rate = Number(data.buy_fee);
  if (Math.abs(rate - Number(body.fee ?? 0)) > 1e-9) throw new Error("O preço mudou. Feche e abra o jogo de novo para ver a taxa antes de pagar.");
  const fee = Math.round(coins * rate * 100) / 100;
  return { fee, total: Math.round((coins + fee) * 100) / 100 };
}

// Cotação do dólar do dia (PTAX venda do Banco Central), guardada em fx_rates.
export async function usdBrl(): Promise<number> {
  const db = admin();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await db.from("fx_rates").select("usd_brl").eq("day", today).maybeSingle();
  if (data) return Number(data.usd_brl);
  for (let back = 0; back < 8; back++) {
    const d = new Date(Date.now() - back * 864e5);
    const mmddyyyy = `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}-${d.getUTCFullYear()}`;
    const url = `https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarDia(dataCotacao=@dataCotacao)?@dataCotacao='${mmddyyyy}'&$format=json`;
    const r = await fetch(url).then((x) => x.json()).catch(() => null);
    const v = r?.value?.[0]?.cotacaoVenda;
    if (v) {
      await db.from("fx_rates").upsert({ day: today, usd_brl: v, source: `BCB PTAX venda ${mmddyyyy}` });
      return Number(v);
    }
  }
  throw new Error("cotação do dólar indisponível");
}

export function siteUrl() {
  return Deno.env.get("SITE_URL") ?? "https://neewhonor.com";
}

export async function hmacHex(algo: "SHA-256" | "SHA-512", key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Envolve um handler com CORS e erros em JSON.
export function serve(handler: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    try {
      return await handler(req);
    } catch (e) {
      console.error(e);
      return json({ error: e instanceof Error ? e.message : String(e) }, 400);
    }
  });
}
