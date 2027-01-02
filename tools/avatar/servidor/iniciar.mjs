// Programa de produção (Node 22): consome a fila do Supabase. Variáveis de ambiente, nunca no repositório:
//   SUPABASE_URL, SUPABASE_ANON_KEY           endereço e chave pública, os mesmos de config.js
//   AVATAR_FILA_EMAIL, AVATAR_FILA_SENHA      conta técnica que só alcança a fila do avatar (conta.sql). A chave mestra do banco não entra aqui
//   SITE                                      pasta com o site (corpos da NH Store e movimentos)
//   AVATAR_MESHY=sim e MESHY_API_KEY          ligam o Meshy. Sem as duas, o provedor Meshy não existe e o pedido falha com a reserva devolvida.
import { createClient } from '@supabase/supabase-js'; import { criaFila } from './fila.mjs'; import { provedorMeshy } from './provedores.mjs';
const E = process.env; for (const k of ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'AVATAR_FILA_EMAIL', 'AVATAR_FILA_SENHA', 'SITE']) if (!E[k]) { console.error('falta ' + k); process.exit(1); }
const s = createClient(E.SUPABASE_URL, E.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: true } }), B = { fotos: 'avatar-fotos', modelos: 'avatar-modelos' }, ok = r => { if (r.error) throw Error('supabase'); return r.data; };
let ultima = 0; const entra = async () => { if (Date.now() - ultima < 30000) return false; ultima = Date.now(); const { error } = await s.auth.signInWithPassword({ email: E.AVATAR_FILA_EMAIL, password: E.AVATAR_FILA_SENHA }); if (error) console.error(new Date().toISOString(), 'não entrou no banco', error.status || ''); return !error; };
const chama = async (n, a) => { const f = () => s.rpc('avatar_fila', { p_f: n, p: a }); let r = await f(); if (r.error && (r.status === 401 || r.status === 403 || r.error.code === '42501') && await entra()) r = await f(); return ok(r); }; // sessão vencida: entra de novo, no máximo a cada 30 s
if (!await entra()) process.exit(1);
const provedores = E.AVATAR_MESHY === 'sim' && E.MESHY_API_KEY ? { meshy: provedorMeshy({ chave: E.MESHY_API_KEY }) } : {};
const fila = criaFila({ site: E.SITE, provedores, diz: (...a) => console.log(new Date().toISOString(), ...a), banco: { rpc: chama }, arquivos: {
  ler: async p => Buffer.from(await ok(await s.storage.from(B.fotos).download(p)).arrayBuffer()), endereco: async p => ok(await s.storage.from(B.fotos).createSignedUrl(p, 900)).signedUrl,
  gravar: async (p, b) => ok(await s.storage.from(B.modelos).upload(p, b, { contentType: 'model/gltf-binary', upsert: true })), apagar: async (l, p) => ok(await s.storage.from(B[l]).remove([p])) } });
fila.comecar(); console.log('fila do avatar no ar; Meshy', provedores.meshy ? 'ligado' : 'desligado'); for (const x of ['SIGTERM', 'SIGINT']) process.on(x, async () => { await fila.parar(); process.exit(0); });
