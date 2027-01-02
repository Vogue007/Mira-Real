// Gera o SQL que põe o catálogo no banco: peças do lote, looks e o destaque da semana. Não liga a loja. Uso: node tools/loja/catalogo.mjs > catalogo.sql
// Roda como uma pessoa administradora que já existe no banco (as funções adm_* registram quem fez). Não duplica: se já houver peças, para e desfaz tudo.
import fs from 'node:fs';
const le = p => JSON.parse(fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8')), L = le('loja/assets/lote.json'), K = le('tools/loja/looks.json');
const t = s => "'" + String(s).replaceAll("'", "''") + "'", arr = a => 'array[' + a.map(t) + ']::text[]', tem = new Set(L.map(p => p.code)), looks = Object.entries(K).filter(([, l]) => l.itens.every(c => tem.has(c)));
console.log(`begin;
do $cat$ declare u uuid; r jsonb; c text; s text; begin
  select a.id into u from auth.users a join admin_emails e on lower(e.email) = lower(a.email) where a.email_confirmed_at is not null order by a.created_at limit 1;
  if u is null then raise exception 'nenhuma conta administradora'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','email',(select email from auth.users where id = u))::text,true);
  if exists(select 1 from store_products where creator is null) then raise exception 'o catálogo já tem peças'; end if;
  r := adm_store_import($lote$${JSON.stringify(L)}$lote$::jsonb);
  if exists(select 1 from jsonb_array_elements(r) x where not (x->>'ok')::boolean) then raise exception 'lote: %', left(r::text,900); end if;
  foreach c in array ${arr(L.map(p => p.code))} loop
    perform adm_store_product(c,'{"license_ok":true,"fit_ok":true}');
    foreach s in array array['adjusting','testing','approved','published'] loop perform adm_store_status(c,s); end loop;
  end loop;
${looks.map(([s, l]) => `  perform adm_store_look(${t(s)},${t(l.nome)},${arr(l.itens)},0);`).join('\n')}
  perform adm_store_week(date_trunc('week', now() at time zone 'UTC')::date,'Look da semana',${arr(['orla-dourada', 'pista-rubra', 'brisa-da-baia'])});
  if (select count(*) from store_products where status = 'published' and creator is null) <> ${L.length} or (select count(*) from store_looks) <> ${looks.length} or exists(select 1 from store_audit()) then raise exception 'conferência do catálogo falhou'; end if;
end $cat$;
commit;`);
