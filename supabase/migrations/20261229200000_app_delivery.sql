-- App delivery: private listing delivery, license keys, and buyer access.
-- Additive and safe to re-run. Apply in the Supabase SQL editor.
-- Do not run this from the app build. Production is shared with Stageboard.
-- This migration does not touch Stageboard tables or the Stageboard auth trigger.

-- ---------------------------------------------------------------------------
-- Public flag only. Delivery secrets live in listing_deliveries, not apps.
-- ---------------------------------------------------------------------------

alter table public.apps add column if not exists delivery_ready boolean not null default false;

comment on column public.apps.delivery_ready is
  'True when the listing has at least one working delivery method. The URLs, files, and instructions stay in listing_deliveries.';

-- ---------------------------------------------------------------------------
-- Private delivery details
-- ---------------------------------------------------------------------------

create table if not exists public.listing_deliveries (
  app_id uuid primary key references public.apps (id) on delete cascade,
  hosted_enabled boolean not null default true,
  hosted_url text,
  file_enabled boolean not null default false,
  file_path text,
  file_name text,
  repo_enabled boolean not null default false,
  repo_url text,
  install_guide text,
  instructions text,
  updated_at timestamptz not null default now()
);

alter table public.listing_deliveries drop constraint if exists listing_deliveries_hosted_url_check;
alter table public.listing_deliveries
  add constraint listing_deliveries_hosted_url_check
  check (hosted_url is null or hosted_url ~* '^https?://');

alter table public.listing_deliveries drop constraint if exists listing_deliveries_repo_url_check;
alter table public.listing_deliveries
  add constraint listing_deliveries_repo_url_check
  check (repo_url is null or repo_url ~* '^https?://');

alter table public.listing_deliveries drop constraint if exists listing_deliveries_instructions_len;
alter table public.listing_deliveries
  add constraint listing_deliveries_instructions_len
  check (instructions is null or char_length(instructions) <= 2000);

alter table public.listing_deliveries drop constraint if exists listing_deliveries_guide_len;
alter table public.listing_deliveries
  add constraint listing_deliveries_guide_len
  check (install_guide is null or char_length(install_guide) <= 4000);

create index if not exists listing_deliveries_file_path_idx on public.listing_deliveries (file_path);

-- ---------------------------------------------------------------------------
-- License keys. Buyers can read their own key. Verification uses the hash.
-- ---------------------------------------------------------------------------

create table if not exists public.license_keys (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null unique references public.purchases (id) on delete cascade,
  app_id uuid not null references public.apps (id) on delete cascade,
  buyer_user_id uuid not null references auth.users (id) on delete cascade,
  license_key text not null unique,
  license_key_hash text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists license_keys_app_id_idx on public.license_keys (app_id);
create index if not exists license_keys_buyer_user_id_idx on public.license_keys (buyer_user_id);

-- ---------------------------------------------------------------------------
-- Access helper. past_due and cancel-at-period-end keep access until the
-- purchase status actually ends. Refunds and lost disputes do not.
-- ---------------------------------------------------------------------------

create or replace function private.purchase_grants_access(purchase_status text)
returns boolean
language sql
immutable
as $$
  select purchase_status in ('paid', 'past_due', 'partially_refunded');
$$;

create or replace function private.buyer_has_app_access(target_app_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.purchases p
    where p.app_id = target_app_id
      and p.buyer_user_id = (select auth.uid())
      and private.purchase_grants_access(p.status)
  );
$$;

revoke all on function private.purchase_grants_access(text) from public, anon, authenticated;
revoke all on function private.buyer_has_app_access(uuid) from public, anon;
grant execute on function private.buyer_has_app_access(uuid) to authenticated;

create or replace function private.sync_listing_delivery_ready()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ready boolean;
  target uuid;
begin
  target := coalesce(new.app_id, old.app_id);
  select
    (
      (d.hosted_enabled and d.hosted_url is not null and d.hosted_url ~* '^https?://')
      or (d.file_enabled and d.file_path is not null and length(d.file_path) > 0)
      or (
        d.repo_enabled
        and (
          (d.repo_url is not null and d.repo_url ~* '^https?://')
          or (d.install_guide is not null and length(trim(d.install_guide)) > 0)
        )
      )
    )
    and (d.hosted_enabled or d.file_enabled or d.repo_enabled)
    and (not d.hosted_enabled or (d.hosted_url is not null and d.hosted_url ~* '^https?://'))
    and (not d.file_enabled or (d.file_path is not null and length(d.file_path) > 0))
    and (
      not d.repo_enabled
      or (d.repo_url is not null and d.repo_url ~* '^https?://')
      or (d.install_guide is not null and length(trim(d.install_guide)) > 0)
    )
  into ready
  from public.listing_deliveries d
  where d.app_id = target;

  update public.apps
  set delivery_ready = coalesce(ready, false)
  where id = target;

  return coalesce(new, old);
end;
$$;

drop trigger if exists listing_deliveries_sync_ready on public.listing_deliveries;
create trigger listing_deliveries_sync_ready
  after insert or update or delete on public.listing_deliveries
  for each row execute function private.sync_listing_delivery_ready();

drop trigger if exists listing_deliveries_set_updated_at on public.listing_deliveries;
create trigger listing_deliveries_set_updated_at
  before update on public.listing_deliveries
  for each row execute function public.set_updated_at();

-- A listing cannot be published, approved, or kept on sale without delivery.
create or replace function private.enforce_listing_delivery_before_sale()
returns trigger
language plpgsql
as $$
begin
  if new.status in ('approved', 'published') and coalesce(new.delivery_ready, false) is not true then
    new.status := 'draft';
  end if;
  return new;
end;
$$;

drop trigger if exists apps_require_delivery_before_sale on public.apps;
create trigger apps_require_delivery_before_sale
  before insert or update of status, delivery_ready on public.apps
  for each row execute function private.enforce_listing_delivery_before_sale();

-- Existing published demo rows stay visible, but they are not delivery-ready.
-- Creators must add delivery before a new listing can go on sale. Existing
-- published rows are left as-is so this migration does not unpublish live data;
-- checkout refuses listings that are not delivery_ready.

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.listing_deliveries enable row level security;
alter table public.license_keys enable row level security;

revoke all on table public.listing_deliveries from anon, authenticated;
revoke all on table public.license_keys from anon, authenticated;
grant select, insert, update, delete on table public.listing_deliveries to authenticated;
grant select on table public.license_keys to authenticated;

drop policy if exists "Creators manage delivery for their listings" on public.listing_deliveries;
create policy "Creators manage delivery for their listings"
  on public.listing_deliveries for all
  to authenticated
  using (
    app_id in (
      select a.id
      from public.apps a
      join public.creators c on c.id = a.creator_id
      where c.user_id = (select auth.uid())
    )
  )
  with check (
    app_id in (
      select a.id
      from public.apps a
      join public.creators c on c.id = a.creator_id
      where c.user_id = (select auth.uid())
    )
  );

drop policy if exists "Buyers with active access can read delivery" on public.listing_deliveries;
create policy "Buyers with active access can read delivery"
  on public.listing_deliveries for select
  to authenticated
  using (private.buyer_has_app_access(app_id));

drop policy if exists "Buyers can read their own license keys" on public.license_keys;
create policy "Buyers can read their own license keys"
  on public.license_keys for select
  to authenticated
  using ((select auth.uid()) = buyer_user_id);

-- ---------------------------------------------------------------------------
-- Private file bucket. Downloads go through short-lived signed URLs after a
-- server-side entitlement check. Buyers do not get a storage SELECT policy.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listing-deliveries',
  'listing-deliveries',
  false,
  52428800,
  null
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit;

drop policy if exists "Listing owners can read their delivery files" on storage.objects;
create policy "Listing owners can read their delivery files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'listing-deliveries'
    and exists (
      select 1
      from public.apps
      join public.creators on creators.id = apps.creator_id
      where apps.id::text = (storage.foldername(name))[1]
        and creators.user_id = (select auth.uid())
    )
  );

drop policy if exists "Listing owners can upload delivery files" on storage.objects;
create policy "Listing owners can upload delivery files"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'listing-deliveries'
    and exists (
      select 1
      from public.apps
      join public.creators on creators.id = apps.creator_id
      where apps.id::text = (storage.foldername(name))[1]
        and creators.user_id = (select auth.uid())
    )
  );

drop policy if exists "Listing owners can update delivery files" on storage.objects;
create policy "Listing owners can update delivery files"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'listing-deliveries'
    and exists (
      select 1
      from public.apps
      join public.creators on creators.id = apps.creator_id
      where apps.id::text = (storage.foldername(name))[1]
        and creators.user_id = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'listing-deliveries'
    and exists (
      select 1
      from public.apps
      join public.creators on creators.id = apps.creator_id
      where apps.id::text = (storage.foldername(name))[1]
        and creators.user_id = (select auth.uid())
    )
  );

drop policy if exists "Listing owners can delete delivery files" on storage.objects;
create policy "Listing owners can delete delivery files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'listing-deliveries'
    and exists (
      select 1
      from public.apps
      join public.creators on creators.id = apps.creator_id
      where apps.id::text = (storage.foldername(name))[1]
        and creators.user_id = (select auth.uid())
    )
  );
