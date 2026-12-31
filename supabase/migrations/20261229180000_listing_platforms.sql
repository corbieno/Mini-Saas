-- Built-with platforms and optional source details for marketplace listings.
-- Safe to re-run. Apply in the Supabase SQL editor. Do not run this from the
-- app build. Production is shared with another app; apply only this file.
--
--   supabase/migrations/20261229180000_listing_platforms.sql
--
-- Existing listings keep working: new columns default to empty / false / null.
-- `tags` and `category` are unchanged so collaboration matching still works.
-- `repository_url` is public listing metadata, not a gated download. Future
-- paid delivery (files, license keys) can add columns beside these fields.

alter table public.apps add column if not exists built_with text[] not null default '{}';
alter table public.apps add column if not exists no_ai boolean not null default false;
alter table public.apps add column if not exists source_kind text;
alter table public.apps add column if not exists repository_url text;
alter table public.apps add column if not exists license text;
alter table public.apps add column if not exists hosting_model text;

comment on column public.apps.built_with is
  'Platforms this listing is built with. Empty when unspecified or no_ai. Independent of category and tags.';
comment on column public.apps.no_ai is
  'True when the creator marked the listing as using no AI platform.';
comment on column public.apps.source_kind is
  'open_source, open_weight, or null when unspecified / closed. Open-weight is not the same as open source.';
comment on column public.apps.repository_url is
  'Optional public http(s) repository URL. Listing metadata only; not a payment-gated download.';
comment on column public.apps.license is
  'Optional license label, for example MIT or Apache-2.0.';
comment on column public.apps.hosting_model is
  'hosted (creator), self_hosted (buyer), both, or null when unspecified.';

alter table public.apps drop constraint if exists apps_built_with_limit;
alter table public.apps
  add constraint apps_built_with_limit
  check (cardinality(built_with) <= 12);

alter table public.apps drop constraint if exists apps_no_ai_built_with;
alter table public.apps
  add constraint apps_no_ai_built_with
  check (not no_ai or cardinality(built_with) = 0);

alter table public.apps drop constraint if exists apps_source_kind_check;
alter table public.apps
  add constraint apps_source_kind_check
  check (source_kind is null or source_kind in ('open_source', 'open_weight'));

alter table public.apps drop constraint if exists apps_hosting_model_check;
alter table public.apps
  add constraint apps_hosting_model_check
  check (hosting_model is null or hosting_model in ('hosted', 'self_hosted', 'both'));

alter table public.apps drop constraint if exists apps_repository_url_http;
alter table public.apps
  add constraint apps_repository_url_http
  check (
    repository_url is null
    or (
      char_length(repository_url) <= 500
      and repository_url ~* '^https?://[^[:space:]]+$'
    )
  );

alter table public.apps drop constraint if exists apps_license_length;
alter table public.apps
  add constraint apps_license_length
  check (license is null or char_length(license) <= 80);

create index if not exists apps_built_with_idx on public.apps using gin (built_with);
create index if not exists apps_source_kind_idx on public.apps (source_kind);
create index if not exists apps_hosting_model_idx on public.apps (hosting_model);

-- Map current platform tags onto built_with. Does not edit tags or category.
-- GPT maps to OpenAI. Re-running leaves rows that already have built_with.
update public.apps
set built_with = mapped.platforms
from (
  select
    apps.id,
    coalesce(
      array_agg(distinct mapped_name) filter (where mapped_name is not null),
      '{}'
    ) as platforms
  from public.apps
  left join lateral unnest(apps.tags) as tag on true
  left join lateral (
    select case lower(trim(tag))
      when 'grok' then 'Grok'
      when 'xai' then 'Grok'
      when 'claude' then 'Claude'
      when 'anthropic' then 'Claude'
      when 'openai' then 'OpenAI'
      when 'gpt' then 'OpenAI'
      when 'chatgpt' then 'OpenAI'
      when 'gemini' then 'Gemini'
      when 'llama' then 'Llama'
      when 'mistral' then 'Mistral'
      when 'deepseek' then 'DeepSeek'
      when 'qwen' then 'Qwen'
      when 'ollama' then 'Ollama'
      when 'hugging face' then 'Hugging Face'
      when 'huggingface' then 'Hugging Face'
      when 'langchain' then 'LangChain'
      when 'n8n' then 'n8n'
      when 'flowise' then 'Flowise'
      else null
    end as mapped_name
  ) mapped on true
  group by apps.id
) mapped
where public.apps.id = mapped.id
  and public.apps.built_with = '{}'
  and public.apps.no_ai = false
  and mapped.platforms <> '{}';
