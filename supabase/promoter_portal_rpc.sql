-- Promoter self-service portal RPC (صفحة المروج).
-- A promoter enters his code + phone; this SECURITY DEFINER function validates
-- the match server-side and returns ONLY that promoter's statement.
-- Anon role cannot read the tables directly (RLS authenticated policies stay).
-- Run in Supabase SQL Editor on project bojtattdueuoysfwmwfv. Applied live 2026-12-20.

create or replace function public.get_promoter_statement(p_code text, p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_promoter internal_promoters%rowtype;
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_balance numeric;
  v_earned numeric;
  v_paid numeric;
  v_commissions int;
  v_forms int;
  v_movements jsonb;
  v_forms_list jsonb;
begin
  if v_digits = '' or coalesce(trim(p_code), '') = '' then
    return null;
  end if;

  select * into v_promoter
  from internal_promoters
  where upper(code) = upper(trim(p_code))
  limit 1;
  if not found then
    return null;
  end if;

  -- Phone must match (exact digits, or last-10 tolerant to +964 vs 07…).
  -- `is true` guard is essential: comparisons against an empty phone2 yield
  -- NULL, and NOT(NULL) would otherwise fall through and leak the statement.
  if not ((
    nullif(regexp_replace(coalesce(v_promoter.phone, ''), '\D', '', 'g'), '') = v_digits
    or nullif(regexp_replace(coalesce(v_promoter.phone2, ''), '\D', '', 'g'), '') = v_digits
    or right(regexp_replace(coalesce(v_promoter.phone, ''), '\D', '', 'g'), 10) = right(v_digits, 10)
    or right(regexp_replace(coalesce(v_promoter.phone2, ''), '\D', '', 'g'), 10) = right(v_digits, 10)
  ) is true) then
    return null;
  end if;

  select coalesce(sum(amount), 0),
         coalesce(sum(case when amount > 0 then amount else 0 end), 0),
         coalesce(sum(case when kind = 'payout' then abs(amount) else 0 end), 0),
         count(*) filter (where kind = 'commission')
    into v_balance, v_earned, v_paid, v_commissions
  from internal_promoter_ledger
  where promoter_id = v_promoter.id;

  select count(*) into v_forms from internal_forms where promoter_id = v_promoter.id;

  select coalesce(jsonb_agg(row_to_json(m)), '[]'::jsonb) into v_movements from (
    select l.created_at, l.kind, l.amount, l.notes, l.method, f.form_code
    from internal_promoter_ledger l
    left join internal_forms f on f.id = l.form_id
    where l.promoter_id = v_promoter.id
    order by l.created_at desc
    limit 60
  ) m;

  select coalesce(jsonb_agg(row_to_json(x)), '[]'::jsonb) into v_forms_list from (
    select form_code, applicant_name, status, created_at
    from internal_forms
    where promoter_id = v_promoter.id
    order by created_at desc
    limit 30
  ) x;

  return jsonb_build_object(
    'promoter', jsonb_build_object(
      'code', v_promoter.code,
      'name', v_promoter.name,
      'is_active', v_promoter.is_active,
      'commission_type', v_promoter.commission_type,
      'commission_value', v_promoter.commission_value
    ),
    'balance', v_balance,
    'earned', v_earned,
    'paid_out', v_paid,
    'commissions_count', v_commissions,
    'forms_count', v_forms,
    'movements', v_movements,
    'forms', v_forms_list
  );
end;
$$;

grant execute on function public.get_promoter_statement(text, text) to anon;
grant execute on function public.get_promoter_statement(text, text) to authenticated;
