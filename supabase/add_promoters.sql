-- Promoters section (المروجون): promoter registry + wallet ledger.
-- Run in Supabase SQL Editor on project bojtattdueuoysfwmwfv (Maksab inside).
-- Already applied live on 2026-12-20.

create table if not exists internal_promoters (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null default '',
  phone text not null default '',
  phone2 text not null default '',
  notes text not null default '',
  commission_type text not null default 'fixed' check (commission_type in ('fixed', 'percent')),
  commission_value numeric not null default 0,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists internal_promoter_ledger (
  id uuid primary key default gen_random_uuid(),
  promoter_id uuid not null references internal_promoters(id) on delete cascade,
  kind text not null check (kind in ('commission', 'payout', 'adjustment')),
  amount numeric not null default 0,
  form_id uuid references internal_forms(id) on delete set null,
  cashbox_id uuid references internal_cashboxes(id) on delete set null,
  method text not null default '',
  notes text not null default '',
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table internal_forms
  add column if not exists promoter_id uuid references internal_promoters(id) on delete set null;

create index if not exists idx_promoter_ledger_promoter on internal_promoter_ledger(promoter_id, created_at desc);
create index if not exists idx_promoter_ledger_form on internal_promoter_ledger(form_id);
create index if not exists idx_forms_promoter on internal_forms(promoter_id);

alter table internal_promoters enable row level security;
alter table internal_promoter_ledger enable row level security;

create policy "promoters_select" on internal_promoters for select to authenticated using (true);
create policy "promoters_insert" on internal_promoters for insert to authenticated with check (true);
create policy "promoters_update" on internal_promoters for update to authenticated using (true) with check (true);
create policy "promoters_delete" on internal_promoters for delete to authenticated using (true);

create policy "promoter_ledger_select" on internal_promoter_ledger for select to authenticated using (true);
create policy "promoter_ledger_insert" on internal_promoter_ledger for insert to authenticated with check (true);
create policy "promoter_ledger_update" on internal_promoter_ledger for update to authenticated using (true) with check (true);
create policy "promoter_ledger_delete" on internal_promoter_ledger for delete to authenticated using (true);
