create extension if not exists pgcrypto;

create table if not exists public.sellers (
  id uuid primary key default gen_random_uuid(),
  firebase_uid text unique,
  email text not null,
  name text,
  public_key text not null unique,
  domain text,
  created_at timestamptz not null default now()
);

create table if not exists public.buyers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  body_measurements jsonb not null default '{}'::jsonb,
  seller_id uuid not null references public.sellers(id) on delete restrict,
  consent_email boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.codes (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  code_value text not null unique,
  buyer_id uuid references public.buyers(id) on delete set null,
  is_redeemed boolean not null default false,
  redeemed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.buyers_pending (
  temp_token uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  code_value text not null references public.codes(code_value) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes')
);

create table if not exists public.garments (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete cascade,
  photo_url text,
  detected_size jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.seller_orders (
  order_id text primary key,
  seller_id uuid not null references public.sellers(id) on delete cascade,
  codes_added integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists codes_available_by_seller_idx
  on public.codes (seller_id, code_value) where is_redeemed = false;
create index if not exists buyers_seller_consent_idx
  on public.buyers (seller_id, consent_email);
create index if not exists buyers_pending_expiry_idx
  on public.buyers_pending (expires_at);
create index if not exists garments_seller_created_idx
  on public.garments (seller_id, created_at desc);

alter table public.sellers enable row level security;
alter table public.buyers enable row level security;
alter table public.codes enable row level security;
alter table public.buyers_pending enable row level security;
alter table public.garments enable row level security;
alter table public.seller_orders enable row level security;

revoke all on public.sellers, public.buyers, public.codes, public.buyers_pending, public.garments, public.seller_orders from anon, authenticated;

create or replace function public.provision_seller_purchase(
  p_firebase_uid text,
  p_email text,
  p_name text,
  p_public_key text,
  p_order_id text default null,
  p_code_count integer default 0
)
returns table(seller_id uuid, codes_added integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seller_id uuid;
  v_new_order boolean := false;
  v_index integer;
  v_code text;
begin
  insert into sellers (firebase_uid, email, name, public_key)
  values (p_firebase_uid, lower(p_email), p_name, p_public_key)
  on conflict (firebase_uid) do update
    set email = excluded.email,
        name = coalesce(nullif(excluded.name, ''), sellers.name),
        public_key = coalesce(nullif(sellers.public_key, ''), excluded.public_key)
  returning id into v_seller_id;

  if p_order_id is not null and p_order_id <> '' and p_code_count > 0 then
    insert into seller_orders (order_id, seller_id, codes_added)
    values (p_order_id, v_seller_id, p_code_count)
    on conflict (order_id) do nothing;
    v_new_order := found;

    if v_new_order then
      for v_index in 1..p_code_count loop
        loop
          v_code := 'WEAR-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
          exit when not exists (select 1 from codes where code_value = v_code);
        end loop;
        insert into codes (seller_id, code_value) values (v_seller_id, v_code);
      end loop;
    end if;
  end if;

  return query select v_seller_id, case when v_new_order then p_code_count else 0 end;
end;
$$;

create or replace function public.reserve_buyer_code(p_public_key text)
returns table(temp_token uuid, seller_id uuid, code_value text, seller_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seller sellers%rowtype;
  v_code codes%rowtype;
  v_token uuid := gen_random_uuid();
begin
  delete from buyers_pending where expires_at <= now();

  select * into v_seller from sellers where public_key = p_public_key;
  if not found then
    raise exception 'SELLER_NOT_FOUND';
  end if;

  select c.* into v_code
  from codes c
  where c.seller_id = v_seller.id
    and c.is_redeemed = false
    and not exists (
      select 1 from buyers_pending p
      where p.code_value = c.code_value and p.expires_at > now()
    )
  order by c.created_at, c.id
  for update of c skip locked
  limit 1;

  if not found then
    raise exception 'NO_CODES_AVAILABLE';
  end if;

  insert into buyers_pending (temp_token, seller_id, code_value, expires_at)
  values (v_token, v_seller.id, v_code.code_value, now() + interval '30 minutes');

  return query select v_token, v_seller.id, v_code.code_value,
    coalesce(nullif(v_seller.name, ''), split_part(v_seller.email, '@', 1));
end;
$$;

create or replace function public.complete_buyer_registration(
  p_token uuid,
  p_email text,
  p_password_hash text,
  p_body_measurements jsonb default '{}'::jsonb,
  p_consent_email boolean default false
)
returns table(buyer_id uuid, seller_id uuid, code_value text, seller_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pending buyers_pending%rowtype;
  v_seller sellers%rowtype;
  v_buyer_id uuid;
begin
  select * into v_pending
  from buyers_pending
  where temp_token = p_token and expires_at > now()
  for update;
  if not found then
    raise exception 'PENDING_TOKEN_INVALID_OR_EXPIRED';
  end if;

  select * into v_seller from sellers where id = v_pending.seller_id;
  if not found then
    raise exception 'SELLER_NOT_FOUND';
  end if;

  insert into buyers (email, password_hash, body_measurements, seller_id, consent_email)
  values (lower(trim(p_email)), p_password_hash, coalesce(p_body_measurements, '{}'::jsonb), v_pending.seller_id, coalesce(p_consent_email, false))
  returning id into v_buyer_id;

  update codes
  set buyer_id = v_buyer_id, is_redeemed = true, redeemed_at = now()
  where code_value = v_pending.code_value
    and seller_id = v_pending.seller_id
    and is_redeemed = false;
  if not found then
    raise exception 'CODE_NOT_AVAILABLE';
  end if;

  delete from buyers_pending where temp_token = p_token;

  return query select v_buyer_id, v_pending.seller_id, v_pending.code_value,
    coalesce(nullif(v_seller.name, ''), split_part(v_seller.email, '@', 1));
end;
$$;

revoke all on function public.reserve_buyer_code(text) from public, anon, authenticated;
revoke all on function public.complete_buyer_registration(uuid, text, text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.provision_seller_purchase(text, text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_buyer_code(text) to service_role;
grant execute on function public.complete_buyer_registration(uuid, text, text, jsonb, boolean) to service_role;
grant execute on function public.provision_seller_purchase(text, text, text, text, text, integer) to service_role;