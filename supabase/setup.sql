-- Bills & Groceries: run this once in Supabase → SQL Editor → New query → Run.
-- It creates the tables, the security rules (only members of a household can see or change
-- its data) and the two functions the app uses to create or join a household.

create table if not exists public.households (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  joined_at    timestamptz not null default now()
);

-- one row per household: all its bills, groceries, trips and history as JSON
create table if not exists public.household_state (
  household_id uuid primary key references public.households(id) on delete cascade,
  data         jsonb not null default '{}'::jsonb,
  client_id    text,
  updated_by   uuid references auth.users(id) on delete set null,
  updated_at   timestamptz not null default now()
);

alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.household_state   enable row level security;

create or replace function public.my_household()
returns uuid language sql stable security definer set search_path = public as $$
  select household_id from public.household_members where user_id = auth.uid()
$$;

drop policy if exists "see my household" on public.households;
create policy "see my household" on public.households
  for select to authenticated using (id = public.my_household());

drop policy if exists "see my membership" on public.household_members;
create policy "see my membership" on public.household_members
  for select to authenticated using (household_id = public.my_household());

drop policy if exists "read my household data" on public.household_state;
create policy "read my household data" on public.household_state
  for select to authenticated using (household_id = public.my_household());

drop policy if exists "add my household data" on public.household_state;
create policy "add my household data" on public.household_state
  for insert to authenticated with check (household_id = public.my_household());

drop policy if exists "change my household data" on public.household_state;
create policy "change my household data" on public.household_state
  for update to authenticated using (household_id = public.my_household())
  with check (household_id = public.my_household());

-- first person: makes the household and gets its 6-letter code
create or replace function public.create_household()
returns text language plpgsql security definer set search_path = public as $$
declare
  hid uuid;
  c   text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select h.code into c from public.household_members m join public.households h on h.id = m.household_id
   where m.user_id = auth.uid();
  if c is not null then return c; end if;
  loop
    c := upper(substr(translate(md5(random()::text || clock_timestamp()::text), '01', ''), 1, 6));
    exit when length(c) = 6 and not exists (select 1 from public.households where code = c);
  end loop;
  insert into public.households (code) values (c) returning id into hid;
  insert into public.household_members (user_id, household_id) values (auth.uid(), hid);
  insert into public.household_state (household_id, data, updated_by) values (hid, '{}'::jsonb, auth.uid());
  return c;
end $$;

-- second person: joins with that code (at most 6 people per household)
create or replace function public.join_household(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  hid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into hid from public.households where code = upper(trim(p_code));
  if hid is null then raise exception 'household not found'; end if;
  if (select count(*) from public.household_members where household_id = hid) >= 6 then
    raise exception 'this household is full';
  end if;
  insert into public.household_members (user_id, household_id) values (auth.uid(), hid)
  on conflict (user_id) do update set household_id = excluded.household_id, joined_at = now();
  return hid;
end $$;

revoke all on function public.create_household() from public, anon;
revoke all on function public.join_household(text) from public, anon;
grant execute on function public.create_household() to authenticated;
grant execute on function public.join_household(text) to authenticated;
grant execute on function public.my_household() to authenticated;

-- live updates between the two phones
do $$ begin
  alter publication supabase_realtime add table public.household_state;
exception when duplicate_object then null; end $$;
