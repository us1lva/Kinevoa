-- FitCoach Cloud: execute no SQL Editor de um projeto Supabase novo.
-- Contas são mantidas pelo Supabase Auth. Nunca exponha a service_role no navegador.

create extension if not exists pgcrypto;

create table if not exists public.fc_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 50),
  email text,
  profile jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Eventos flexíveis preservam o funcionamento offline e permitem evoluir o produto sem perder dados.
create table if not exists public.fc_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('log', 'session', 'message', 'mood')),
  id text not null check (char_length(id) between 1 and 120),
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

create table if not exists public.fc_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_ms bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- Consentimento explícito para dados de treino e informações potencialmente sensíveis.
create table if not exists public.fc_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  terms_version text not null,
  privacy_accepted_at timestamptz not null default now(),
  health_data_accepted_at timestamptz,
  marketing_accepted_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists fc_records_user_created_idx on public.fc_records (user_id, created_at desc);
create index if not exists fc_records_user_kind_idx on public.fc_records (user_id, kind, deleted);

create or replace function public.fc_set_updated_at()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists fc_profiles_updated_at on public.fc_profiles;
create trigger fc_profiles_updated_at before update on public.fc_profiles for each row execute function public.fc_set_updated_at();
drop trigger if exists fc_records_updated_at on public.fc_records;
create trigger fc_records_updated_at before update on public.fc_records for each row execute function public.fc_set_updated_at();
drop trigger if exists fc_states_updated_at on public.fc_states;
create trigger fc_states_updated_at before update on public.fc_states for each row execute function public.fc_set_updated_at();
drop trigger if exists fc_consents_updated_at on public.fc_consents;
create trigger fc_consents_updated_at before update on public.fc_consents for each row execute function public.fc_set_updated_at();

alter table public.fc_profiles enable row level security;
alter table public.fc_records enable row level security;
alter table public.fc_states enable row level security;
alter table public.fc_consents enable row level security;

drop policy if exists "profile belongs to signed-in user" on public.fc_profiles;
drop policy if exists "records belong to signed-in user" on public.fc_records;
drop policy if exists "state belongs to signed-in user" on public.fc_states;
drop policy if exists "consent belongs to signed-in user" on public.fc_consents;
create policy "profile belongs to signed-in user" on public.fc_profiles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "records belong to signed-in user" on public.fc_records for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "state belongs to signed-in user" on public.fc_states for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "consent belongs to signed-in user" on public.fc_consents for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Painel administrativo: use somente com service_role (nunca no browser).
create or replace view public.fc_series with (security_invoker = true) as
select r.user_id, r.created_at, r.data->>'exercise' as exercicio,
       nullif(r.data->>'weight', '')::numeric as carga_kg,
       nullif(r.data->>'reps', '')::int as repeticoes,
       r.data->>'sessionTitle' as sessao
from public.fc_records r
where r.kind = 'log' and not r.deleted;

revoke all on public.fc_profiles, public.fc_records, public.fc_states, public.fc_consents, public.fc_series from anon, authenticated;
grant select, insert, update, delete on public.fc_profiles, public.fc_records, public.fc_states, public.fc_consents to authenticated;

-- Cota diária da IA. A função usa o JWT do usuário e não expõe dados de outros usuários.
create table if not exists public.fc_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default current_date,
  requests integer not null default 0 check (requests >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);
alter table public.fc_ai_usage enable row level security;
revoke all on public.fc_ai_usage from anon, authenticated;
create or replace function public.fc_consume_ai_quota(max_requests integer default 20)
returns boolean language plpgsql security definer set search_path = public as $$
declare allowed boolean;
begin
  if auth.uid() is null then return false; end if;
  insert into public.fc_ai_usage(user_id, usage_date, requests)
  values (auth.uid(), current_date, 1)
  on conflict (user_id, usage_date) do update set requests = fc_ai_usage.requests + 1, updated_at = now()
  where fc_ai_usage.requests < max_requests
  returning true into allowed;
  return coalesce(allowed, false);
end;
$$;
revoke all on function public.fc_consume_ai_quota(integer) from public;
grant execute on function public.fc_consume_ai_quota(integer) to authenticated;
