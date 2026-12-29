-- Buyer checkout, purchase records, Connect transfer flags, and webhook retries.
-- Additive and safe to re-run. Apply in the Supabase SQL editor.
-- Do not run this from the app build. Production is shared with Stageboard.

-- ---------------------------------------------------------------------------
-- Creators: marketplace transfer readiness (Accounts v2 recipient capability)
-- ---------------------------------------------------------------------------

alter table public.creators add column if not exists transfers_enabled boolean not null default false;

alter table public.apps add column if not exists fee_plan text not null default 'percent';

alter table public.apps drop constraint if exists apps_fee_plan_check;
alter table public.apps
  add constraint apps_fee_plan_check
  check (fee_plan in ('percent', 'ad_option'));

comment on column public.apps.fee_plan is
  'percent = platform fee from STRIPE_PLATFORM_FEE_PERCENT (owner value 20). ad_option = 0% platform fee and ads on the listing page. Checkout reads this from the database.';

comment on column public.creators.transfers_enabled is
  'True when the connected account can receive destination-charge transfers. Synced from Stripe; creators cannot write this column.';

-- ---------------------------------------------------------------------------
-- Purchases
-- ---------------------------------------------------------------------------

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_user_id uuid not null references auth.users (id) on delete cascade,
  buyer_email text,
  app_id uuid not null references public.apps (id) on delete restrict,
  creator_id uuid not null references public.creators (id) on delete restrict,
  pricing_model text not null,
  fee_plan text not null default 'percent',
  status text not null default 'pending',
  amount_cents integer not null default 0,
  platform_fee_cents integer not null default 0,
  processing_fee_cents integer not null default 0,
  creator_amount_cents integer not null default 0,
  platform_fee_percent numeric,
  currency text not null default 'usd',
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text,
  stripe_subscription_id text,
  stripe_customer_id text,
  stripe_invoice_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  refunded_cents integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.purchases drop constraint if exists purchases_status_check;
alter table public.purchases
  add constraint purchases_status_check
  check (status in (
    'pending',
    'paid',
    'past_due',
    'cancelled',
    'refunded',
    'partially_refunded',
    'disputed',
    'failed'
  ));

alter table public.purchases drop constraint if exists purchases_pricing_model_check;
alter table public.purchases
  add constraint purchases_pricing_model_check
  check (pricing_model in ('subscription', 'one_time', 'free'));

alter table public.purchases drop constraint if exists purchases_fee_plan_check;
alter table public.purchases
  add constraint purchases_fee_plan_check
  check (fee_plan in ('percent', 'ad_option', 'free'));

alter table public.purchases drop constraint if exists purchases_amounts_nonnegative;
alter table public.purchases
  add constraint purchases_amounts_nonnegative
  check (
    amount_cents >= 0
    and platform_fee_cents >= 0
    and processing_fee_cents >= 0
    and creator_amount_cents >= 0
    and refunded_cents >= 0
  );

create index if not exists purchases_buyer_user_id_idx on public.purchases (buyer_user_id);
create index if not exists purchases_app_id_idx on public.purchases (app_id);
create index if not exists purchases_creator_id_idx on public.purchases (creator_id);
create index if not exists purchases_status_idx on public.purchases (status);
create index if not exists purchases_stripe_subscription_id_idx on public.purchases (stripe_subscription_id);
create index if not exists purchases_stripe_payment_intent_id_idx on public.purchases (stripe_payment_intent_id);

drop trigger if exists purchases_set_updated_at on public.purchases;
create trigger purchases_set_updated_at
  before update on public.purchases
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Webhook retry bookkeeping
-- ---------------------------------------------------------------------------

alter table public.webhook_events add column if not exists processed_at timestamptz;
alter table public.webhook_events add column if not exists last_error text;
alter table public.webhook_events add column if not exists attempt_count integer not null default 0;

-- ---------------------------------------------------------------------------
-- Creators cannot change Stripe IDs, payout flags, or approval status
-- ---------------------------------------------------------------------------

create or replace function public.protect_creator_privileged_fields()
returns trigger
language plpgsql
as $$
declare
  jwt_role text := coalesce(auth.jwt() ->> 'role', '');
begin
  if jwt_role = 'service_role' or current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.stripe_account_id := null;
    new.charges_enabled := false;
    new.payouts_enabled := false;
    new.details_submitted := false;
    new.transfers_enabled := false;
    if new.status is distinct from 'pending' then
      new.status := 'pending';
    end if;
    return new;
  end if;

  new.stripe_account_id := old.stripe_account_id;
  new.charges_enabled := old.charges_enabled;
  new.payouts_enabled := old.payouts_enabled;
  new.details_submitted := old.details_submitted;
  new.transfers_enabled := old.transfers_enabled;
  new.status := old.status;
  new.user_id := old.user_id;
  return new;
end;
$$;

drop trigger if exists creators_protect_privileged_fields on public.creators;
create trigger creators_protect_privileged_fields
  before insert or update on public.creators
  for each row execute function public.protect_creator_privileged_fields();

revoke all on table public.creators from anon, authenticated;
grant select on table public.creators to anon, authenticated;
grant insert (id, user_id, workspace_name, contact_email, country, created_at, updated_at)
  on table public.creators to authenticated;
grant update (workspace_name, contact_email, country, updated_at)
  on table public.creators to authenticated;

-- ---------------------------------------------------------------------------
-- Purchases RLS: buyers see their own; creators see sales of their apps
-- ---------------------------------------------------------------------------

alter table public.purchases enable row level security;

drop policy if exists "Buyers can read their purchases" on public.purchases;
create policy "Buyers can read their purchases"
  on public.purchases for select
  to authenticated
  using ((select auth.uid()) = buyer_user_id);

drop policy if exists "Creators can read sales of their apps" on public.purchases;
create policy "Creators can read sales of their apps"
  on public.purchases for select
  to authenticated
  using (
    creator_id in (select id from public.creators where user_id = (select auth.uid()))
  );

revoke all on table public.purchases from anon, authenticated;
grant select on table public.purchases to authenticated;

-- ---------------------------------------------------------------------------
-- Dashboard metrics from real purchases (listing owner only)
-- ---------------------------------------------------------------------------

create or replace function public.creator_metrics()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  cid uuid;
  result json;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select id into cid from public.creators where user_id = uid;

  if cid is null then
    return json_build_object(
      'mrr', 0,
      'gross_mrr', 0,
      'platform_fee_percent', null,
      'active_installs', 0,
      'cancelled_installs', 0,
      'churn_rate', 0,
      'apps_count', 0,
      'next_payout', null
    );
  end if;

  select json_build_object(
    'mrr', coalesce((
      select sum(p.creator_amount_cents)::numeric / 100
      from public.purchases p
      where p.creator_id = cid
        and p.pricing_model = 'subscription'
        and p.status in ('paid', 'past_due')
    ), 0),
    'gross_mrr', coalesce((
      select sum(p.amount_cents)::numeric / 100
      from public.purchases p
      where p.creator_id = cid
        and p.pricing_model = 'subscription'
        and p.status in ('paid', 'past_due')
    ), 0),
    'platform_fee_percent', (
      select p.platform_fee_percent
      from public.purchases p
      where p.creator_id = cid
        and p.platform_fee_percent is not null
      order by p.created_at desc
      limit 1
    ),
    'active_installs', (
      select count(*)::int
      from public.purchases p
      where p.creator_id = cid
        and p.status in ('paid', 'past_due')
    ),
    'cancelled_installs', (
      select count(*)::int
      from public.purchases p
      where p.creator_id = cid
        and p.status in ('cancelled', 'refunded')
    ),
    'churn_rate', (
      select case
        when count(*) filter (where p.status in ('paid', 'past_due', 'cancelled', 'refunded')) = 0 then 0
        else round(
          (
            count(*) filter (where p.status in ('cancelled', 'refunded'))::numeric
            / count(*) filter (where p.status in ('paid', 'past_due', 'cancelled', 'refunded'))
          ) * 100,
          1
        )
      end
      from public.purchases p
      where p.creator_id = cid
    ),
    'apps_count', (
      select count(*)::int from public.apps where creator_id = cid
    ),
    'next_payout', (
      select json_build_object(
        'amount', p.amount,
        'currency', p.currency,
        'payout_date', p.payout_date,
        'stripe_transfer_id', p.stripe_transfer_id
      )
      from public.payouts p
      where p.creator_id = cid
      order by p.payout_date desc
      limit 1
    )
  ) into result;

  return result;
end;
$$;

grant execute on function public.creator_metrics() to authenticated;
