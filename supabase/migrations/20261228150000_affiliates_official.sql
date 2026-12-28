-- Indique e ganhe no site oficial: política sem o nome de simulação e saque pago à mão pela equipe, com a mesma verificação e a mesma chave dos saques da carteira.
-- Não liga nada: o programa continua no modo em que estava, e o saque nasce desligado (manual_payouts). Pagamento automático continua proibido (real_payouts).
begin;
alter table public.aff_config add column manual_payouts boolean not null default false;
alter table public.aff_payouts add column key_type text, add column pay_key text, add column full_name text, add column cpf text, add column fx_rate numeric,
  add constraint aff_payouts_who check (mode = 'test' or (key_type is not null and pay_key is not null and full_name is not null and fx_rate > 0)); -- para quem pagar fica gravado no pedido
insert into public.aff_policies(name,cpa_cents,cpa_deposit_cents,cpa_rounds,block_cents,block_reward_cents,first_block,win_bps)
  values('oficial-1',500,5000,5,5000,100,'included',1000);

create or replace function public.aff_payout_request(p_cents bigint, p_pay_on date) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); m text := aff_mode(); z text := (select tz from aff_config where id = 1); t timestamptz; d date; p aff_payouts; v bigint; legs jsonb; i uuid := gen_random_uuid(); st settings; ky kyc; pk payout_keys; fx numeric;
begin
  if m = 'off' then raise exception 'o programa Indique e ganhe está desligado'; end if;
  if m = 'real' and not (select manual_payouts from aff_config where id = 1) then raise exception 'saques de indicação ainda não estão liberados'; end if;
  if z is null then raise exception 'saque indisponível: falta definir o fuso do programa'; end if;
  perform aff_lock(array[u]);
  t := aff_now(u); d := (t at time zone z)::date;
  select * into p from aff_payouts where user_id = u and request_on = d and status not in ('failed','cancelled');
  if p.id is not null then return jsonb_build_object('id',p.id,'cents',p.cents,'pay_on',p.pay_on,'already',true); end if;
  if extract(isodow from d) <> 5 then raise exception 'o pedido é feito na sexta-feira. Próxima: %', to_char(aff_friday(d),'DD/MM/YYYY'); end if;
  select coalesce(sum(cents),0) into v from aff_commissions where referrer = u and status = 'available' and mode = m;
  if m = 'real' then -- mesmas exigências do saque da carteira, e a verificação precisa estar aprovada
    select * into st from settings where id = 1; select * into ky from kyc where user_id = u; select * into pk from payout_keys where user_id = u;
    if ky.user_id is null or ky.status <> 'approved' then raise exception 'para sacar, sua verificação de conta precisa estar aprovada'; end if;
    if pk.user_id is null then raise exception 'para sacar, cadastre na carteira como quer receber'; end if;
    if ky.cpf is null and pk.key_type <> 'usdt_trc20' then raise exception 'sem CPF, o saque é só em USDT (TRC20)'; end if;
    if pk.changes > 0 and pk.updated_at > now() - make_interval(hours => st.key_cooldown_hours) then raise exception 'por segurança, saques ficam liberados % h depois de trocar a chave', st.key_cooldown_hours; end if;
    select usd_brl into fx from fx_rates order by day desc limit 1;
    if fx is null then raise exception 'cotação indisponível, tente mais tarde'; end if;
  end if;
  if v = 0 then raise exception 'não há comissão disponível para saque'; end if;
  if p_cents is distinct from v or p_pay_on is distinct from d + 7 then raise exception 'o valor ou a data mudou: confira e confirme de novo'; end if;
  insert into aff_payouts(id,user_id,mode,cents,request_on,pay_on,tz,requested_at,due_at,key_type,pay_key,full_name,cpf,fx_rate) values(i,u,m,v,d,d + 7,z,t,(d + 7)::timestamp at time zone z,pk.key_type,pk.pix_key,ky.full_name,ky.cpf,fx);
  select jsonb_agg(jsonb_build_object('a','aff:'||kind||':'||u,'v',-aff_nc(s))) into legs from (select kind, sum(cents)::bigint s from aff_commissions where referrer = u and status = 'available' and mode = m group by kind order by kind) x;
  perform post_tx('affiliate_hold','aff_hold:'||i,u,null,legs || jsonb_build_object('a','affhold:'||i,'v',aff_nc(v)),jsonb_build_object('payout',i));
  update aff_commissions set status = 'reserved', payout_id = i where referrer = u and status = 'available' and mode = m;
  return jsonb_build_object('id',i,'cents',v,'pay_on',d + 7,'already',false);
end $$;

-- Antes de pagar, a equipe trava o saque: daqui em diante um estorno não muda o valor, vai para revisão. p_cents é o que a tela mostrou.
create function public.adm_aff_pay_start(p_id uuid, p_cents bigint) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p aff_payouts;
begin
  perform admin_guard('indicacao_pagar', p_id::text, jsonb_build_object('centavos',p_cents));
  perform aff_lock(array[(select user_id from aff_payouts where id = p_id)]);
  select * into p from aff_payouts where id = p_id for update;
  if p.id is null then raise exception 'saque não encontrado'; end if;
  if p.mode <> 'real' then raise exception 'saque de teste não se paga'; end if;
  if p.status <> 'reserved' then raise exception 'este saque já está sendo tratado: atualize a página'; end if;
  if p.due_at > now() then raise exception 'este saque só vence em %', to_char(p.pay_on,'DD/MM/YYYY'); end if;
  if p.cents is distinct from p_cents then raise exception 'o valor mudou por causa de um estorno: confira de novo'; end if;
  update aff_payouts set status = 'processing', sent_at = now(), attempts = attempts + 1 where id = p.id;
  return jsonb_build_object('status','processing');
end $$;
revoke all on function public.adm_aff_pay_start(uuid,bigint) from public, anon, authenticated;
grant execute on function public.adm_aff_pay_start(uuid,bigint) to authenticated; -- só passa por admin_guard

create or replace function public.aff_payout_result(p_id uuid, p_result text, p_ref text default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p aff_payouts; legs jsonb;
begin
  perform admin_guard('indicacao_saque', p_id::text, jsonb_build_object('resultado',p_result,'comprovante',p_ref,'nota',p_note));
  if p_result is null or p_result not in ('paid','failed','unknown','absent','returned') then raise exception 'resposta inválida'; end if;
  perform aff_lock(array[(select user_id from aff_payouts where id = p_id)]);
  select * into p from aff_payouts where id = p_id for update;
  if p.id is null then raise exception 'saque não encontrado'; end if;
  if p.mode = 'test' and aff_mode() <> 'test' then raise exception 'saque de teste: este banco não está em modo de teste'; end if; -- os reais podem ser concluídos mesmo com o programa desligado
  if p_result = 'paid' then
    if length(btrim(coalesce(p_ref,''))) < 4 then raise exception 'falta o comprovante do provedor'; end if;
    if p.status = 'paid' then
      if p.provider_ref <> p_ref then raise exception 'este saque já foi pago com outro comprovante: confira se houve pagamento em dobro'; end if;
      return jsonb_build_object('status','paid','already',true); end if;
    if p.status <> 'processing' then raise exception 'este saque não está em processamento'; end if;
    perform post_tx('affiliate_paid','aff_paid:'||p.id,p.user_id,null,jsonb_build_array(jsonb_build_object('a','affhold:'||p.id,'v',-aff_nc(p.cents)), jsonb_build_object('a','ext:affiliate_out','v',aff_nc(p.cents))),jsonb_build_object('payout',p.id,'ref',p_ref));
    update aff_payouts set status = 'paid', provider_ref = p_ref, uncertain = false, closed_at = now() where id = p.id;
  elsif p_result = 'unknown' then
    if p.status <> 'processing' then raise exception 'este saque não está em processamento'; end if;
    update aff_payouts set uncertain = true, note = p_note where id = p.id;
  elsif p_result = 'absent' then -- o provedor confirmou que não existe pagamento com a nossa chave: pode mandar de novo, com a mesma chave
    if p.status <> 'processing' or not p.uncertain then raise exception 'só um saque sem resposta clara pode ser repetido'; end if;
    update aff_payouts set uncertain = false, attempts = attempts + 1, sent_at = now(), note = p_note where id = p.id;
    return jsonb_build_object('status','processing','idempotency_key','aff:'||p.id);
  else -- failed (não saiu) ou returned (saiu e voltou): o valor volta a ficar disponível, na origem dele
    if p.status = p_result then return jsonb_build_object('status',p.status,'already',true); end if;
    if p.status <> (case p_result when 'failed' then 'processing' else 'paid' end) then raise exception 'este saque não pode receber essa resposta'; end if;
    if p_result = 'failed' and p.uncertain then raise exception 'resposta incerta: confira com o provedor antes'; end if;
    select jsonb_agg(jsonb_build_object('a','aff:'||kind||':'||p.user_id,'v',aff_nc(s))) into legs from (select kind, sum(cents)::bigint s from aff_commissions where payout_id = p.id group by kind order by kind) x;
    perform post_tx('affiliate_back','aff_'||p_result||':'||p.id,p.user_id,null,legs || jsonb_build_object('a',case p_result when 'failed' then 'affhold:'||p.id else 'ext:affiliate_out' end,'v',-aff_nc(p.cents)),jsonb_build_object('payout',p.id,'result',p_result));
    update aff_commissions set status = 'available', payout_id = null where payout_id = p.id;
    update aff_payouts set status = p_result, note = p_note, closed_at = now() where id = p.id;
    -- comissão que estava em revisão porque o valor tinha saído: voltou, então o estorno já pode ser feito
    declare a record; begin
      for a in select j.id, j.commission_id, j.reason from aff_adjustments j join aff_commissions k on k.id = j.commission_id where k.referrer = p.user_id and k.status = 'available' and j.state = 'review' loop
        update aff_adjustments set state = 'cancelled', note = 'o valor voltou: estorno feito no livro-caixa', decided_at = now() where id = a.id;
        perform aff_reverse(a.commission_id, a.reason);
        update aff_progress g set cpa = 'reversed' from aff_commissions k where k.id = a.commission_id and k.kind = 'cpa' and g.referred = k.referred;
      end loop; end;
  end if;
  return jsonb_build_object('status',(select status from aff_payouts where id = p.id));
end $$;

create or replace function public.aff_home() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uid_or_fail(); m text := aff_mode(); c aff_config; r aff_policies; d date;
begin
  if m = 'off' then return jsonb_build_object('mode','off'); end if;
  perform aff_release(u);
  select * into c from aff_config where id = 1; select * into r from aff_policies where id = c.policy_id;
  d := (aff_now(u) at time zone c.tz)::date;
  return jsonb_build_object('mode',m,'code',my_ref_code(),
    'policy',jsonb_build_object('cpa',r.cpa_cents,'cpa_deposit',r.cpa_deposit_cents,'cpa_rounds',r.cpa_rounds,'block',r.block_cents,'block_reward',r.block_reward_cents,'first_block',r.first_block,'blocks_need_cpa',r.blocks_need_cpa,'win_bps',r.win_bps,'hold_days',r.hold_days),
    'origins',(select jsonb_object_agg(k, (select jsonb_build_object(
        'pending',coalesce(sum(x.cents) filter (where s = 'pending'),0),'available',coalesce(sum(x.cents) filter (where s = 'available'),0),
        'reserved',coalesce(sum(x.cents) filter (where s = 'reserved'),0),'processing',coalesce(sum(x.cents) filter (where s = 'processing'),0),'paid',coalesce(sum(x.cents) filter (where s = 'paid'),0))
      from (select a.cents, aff_state(a,p) s from aff_commissions a left join aff_payouts p on p.id = a.payout_id where a.referrer = u and a.kind = k and a.mode = m) x)) from unnest(array['cpa','deposit','win']) k),
    'payout',case when c.tz is null then null else jsonb_build_object('tz',c.tz,'today',d,'open',extract(isodow from d) = 5,'request_on',aff_friday(d),'pay_on',aff_friday(d) + 7,'enabled',m = 'test' or c.manual_payouts,'ready',m = 'test' or exists(select 1 from kyc k join payout_keys x on x.user_id = k.user_id where k.user_id = u and k.status = 'approved'),
      'done',exists(select 1 from aff_payouts where user_id = u and request_on = d and status not in ('failed','cancelled'))) end,
    'friends',coalesce((select jsonb_agg(y.j order by y.at desc) from (select f.created_at at, jsonb_build_object('nick',aff_mask(n.nick),'since',f.created_at::date,'cpa',coalesce(g.cpa,'open'),
        -- só o que falta para a ativação; nunca o total depositado nem a lista de partidas
        'deposit',least(greatest(coalesce(aff_total(f.referred),0),0),q.cpa_deposit_cents),'deposit_goal',q.cpa_deposit_cents,
        'rounds',least((select count(*) from aff_rounds x where x.referred = f.referred),q.cpa_rounds),'rounds_goal',q.cpa_rounds) j
      from referrals f left join profiles n on n.id = f.referred left join aff_progress g on g.referred = f.referred join aff_policies q on q.id = coalesce(g.policy_id,r.id)
      where f.referrer = u order by f.created_at desc limit 50) y),'[]'),
    'friends_total',(select count(*) from referrals where referrer = u));
end $$;

create or replace function public.adm_aff() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform admin_guard();
  return jsonb_build_object('mode',aff_mode(),'config',(select to_jsonb(c) - 'public_key_hash' - 'id' from aff_config c where id = 1),'policy',(select to_jsonb(p) from aff_policies p join aff_config c on c.policy_id = p.id),
    'origins',(select jsonb_object_agg(k,(select jsonb_build_object('count',count(*) filter (where c.status <> 'reversed'),'cents',coalesce(sum(c.cents) filter (where c.status <> 'reversed'),0),'reversed',coalesce(sum(c.cents) filter (where c.status = 'reversed'),0)) from aff_commissions c where c.kind = k)) from unnest(array['cpa','deposit','win']) k),
    'problems',coalesce((select jsonb_agg(to_jsonb(a)) from aff_audit() a),'[]'),
    'payouts',coalesce((select jsonb_agg(to_jsonb(x)) from (select p.id, p.user_id, p.mode, n.nick, p.cents, p.status, p.uncertain, p.request_on, p.pay_on, p.due_at <= now() due, p.provider_ref, p.attempts, p.note, p.key_type, p.pay_key, p.full_name, p.cpf, floor(p.cents * p.fx_rate) / 100 brl from aff_payouts p left join profiles n on n.id = p.user_id order by (p.status in ('processing','reserved')) desc, p.due_at desc limit 50) x),'[]'),
    'reviews',coalesce((select jsonb_agg(to_jsonb(x)) from (select a.id, a.cents, a.reason, a.at, c.kind, n.nick from aff_adjustments a join aff_commissions c on c.id = a.commission_id left join profiles n on n.id = c.referrer where a.state = 'review' order by a.at limit 100) x),'[]'));
end $$;
commit;
