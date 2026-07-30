create table if not exists public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null,
  is_public boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  crime text,
  clue text,
  winner text,
  created_at timestamptz not null default now()
);

create table if not exists public.room_players (
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  user_id uuid not null,
  name text not null check (char_length(name) between 1 and 18),
  is_ready boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.player_secrets (
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('Innocent', 'Culprit')),
  alibi text not null,
  anchor text not null,
  primary key (room_id, user_id)
);

create table if not exists public.room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  user_id uuid not null,
  player_name text not null,
  body text not null check (char_length(body) between 1 and 500),
  kind text not null default 'chat',
  created_at timestamptz not null default now()
);

create table if not exists public.online_votes (
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  voter_id uuid not null,
  suspect_id uuid not null,
  primary key (room_id, voter_id)
);

alter table public.game_rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.player_secrets enable row level security;
alter table public.room_messages enable row level security;
alter table public.online_votes enable row level security;

create or replace function public.is_room_member(p_room_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from room_players where room_id = p_room_id and user_id = auth.uid()) $$;

drop policy if exists "members read rooms" on public.game_rooms;
create policy "members read rooms" on public.game_rooms for select to authenticated
using (public.is_room_member(id) or (is_public and status = 'waiting'));

drop policy if exists "members read players" on public.room_players;
create policy "members read players" on public.room_players for select to authenticated
using (public.is_room_member(room_id));

drop policy if exists "players read own secret" on public.player_secrets;
create policy "players read own secret" on public.player_secrets for select to authenticated
using (user_id = (select auth.uid()) and public.is_room_member(room_id));

drop policy if exists "members read messages" on public.room_messages;
create policy "members read messages" on public.room_messages for select to authenticated
using (public.is_room_member(room_id));

drop policy if exists "members send messages" on public.room_messages;
create policy "members send messages" on public.room_messages for insert to authenticated
with check (user_id = (select auth.uid()) and public.is_room_member(room_id));

create or replace function public.new_room_code()
returns text language plpgsql volatile set search_path = public
as $$
declare result text;
begin
  loop
    result := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists(select 1 from game_rooms where code = result);
  end loop;
  return result;
end $$;

create or replace function public.create_game_room(p_name text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  v_room_id uuid;
  v_code text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  v_code := new_room_code();
  insert into game_rooms(code, host_id, is_public)
  values (v_code, auth.uid(), false);
  select id into v_room_id from game_rooms where code = v_code;
  insert into room_players(room_id, user_id, name) values (v_room_id, auth.uid(), trim(p_name));
  return v_room_id;
end $$;

create or replace function public.join_game_room(p_code text, p_name text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare room game_rooms%rowtype;
begin
  select * into room from game_rooms where code = upper(trim(p_code)) and status = 'waiting';
  if room.id is null then raise exception 'Room not found or already started'; end if;
  if (select count(*) from room_players where room_id = room.id) >= 8 then raise exception 'Room is full'; end if;
  insert into room_players(room_id, user_id, name) values (room.id, auth.uid(), trim(p_name))
  on conflict (room_id, user_id) do update set name = excluded.name;
  return room.id;
end $$;

create or replace function public.find_online_match(p_name text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  v_room_id uuid;
  v_code text;
begin
  select r.id into v_room_id
  from game_rooms r
  where r.is_public and r.status = 'waiting'
    and (select count(*) from room_players p where p.room_id = r.id) < 8
  order by r.created_at limit 1 for update skip locked;

  if v_room_id is null then
    v_code := new_room_code();
    insert into game_rooms(code, host_id, is_public)
    values (v_code, auth.uid(), true);
    select id into v_room_id from game_rooms where code = v_code;
  end if;
  insert into room_players(room_id, user_id, name) values (v_room_id, auth.uid(), trim(p_name))
  on conflict (room_id, user_id) do update set name = excluded.name;
  return v_room_id;
end $$;

create or replace function public.start_online_game(p_room_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare
  culprit uuid;
  player record;
  partner text;
  player_count int;
  crimes text[] := array[
    'Someone stole the principal''s pet snake.',
    'Someone replaced the birthday cake with a cardboard fake.',
    'Someone released forty pigeons inside the museum.',
    'Someone deleted the final episode of everyone''s favorite show.'
  ];
  clues text[] := array[
    'A red thread was found nearby.',
    'There was blue icing on a doorknob.',
    'A silver key was left behind.',
    'A half-finished soda was found.'
  ];
begin
  if not exists(select 1 from game_rooms where id = p_room_id and host_id = auth.uid() and status = 'waiting')
    then raise exception 'Only the host can start this room'; end if;
  select count(*) into player_count from room_players where room_id = p_room_id;
  if player_count < 4 then raise exception 'At least four players are required'; end if;
  select user_id into culprit from room_players where room_id = p_room_id order by random() limit 1;
  delete from player_secrets where room_id = p_room_id;
  delete from online_votes where room_id = p_room_id;

  for player in select * from room_players where room_id = p_room_id loop
    select name into partner from room_players
      where room_id = p_room_id and user_id <> player.user_id order by random() limit 1;
    if player.user_id = culprit then
      insert into player_secrets values (
        p_room_id, player.user_id, 'Culprit',
        'You committed the crime. Claim you were in the kitchen with ' || partner || '.',
        'Your invented activity is looking for a charger. Keep your story consistent.'
      );
    else
      insert into player_secrets values (
        p_room_id, player.user_id, 'Innocent',
        'You were near the library returning a book. ' || partner || ' was nearby.',
        'Shared memory: the lights flickered. This fact is true.'
      );
    end if;
  end loop;

  update game_rooms set
    status = 'playing',
    crime = crimes[1 + floor(random() * array_length(crimes, 1))::int],
    clue = clues[1 + floor(random() * array_length(clues, 1))::int],
    winner = null
  where id = p_room_id;
end $$;

create or replace function public.cast_online_vote(p_room_id uuid, p_suspect_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare total_players int; total_votes int; accused uuid; accused_role text;
begin
  if not public.is_room_member(p_room_id) then raise exception 'Not a member of this room'; end if;
  if not exists(select 1 from game_rooms where id = p_room_id and status = 'playing')
    then raise exception 'Voting is closed'; end if;
  if not exists(select 1 from room_players where room_id = p_room_id and user_id = p_suspect_id)
    then raise exception 'Invalid suspect'; end if;

  insert into online_votes(room_id, voter_id, suspect_id)
  values (p_room_id, auth.uid(), p_suspect_id)
  on conflict (room_id, voter_id) do update set suspect_id = excluded.suspect_id;

  select count(*) into total_players from room_players where room_id = p_room_id;
  select count(*) into total_votes from online_votes where room_id = p_room_id;
  if total_votes >= total_players then
    select suspect_id into accused from online_votes where room_id = p_room_id
      group by suspect_id order by count(*) desc, suspect_id limit 1;
    select role into accused_role from player_secrets where room_id = p_room_id and user_id = accused;
    update game_rooms set status = 'finished',
      winner = case when accused_role = 'Culprit' then 'Innocents' else 'Culprit' end
    where id = p_room_id;
  end if;
end $$;

grant execute on function public.create_game_room(text) to authenticated;
grant execute on function public.join_game_room(text, text) to authenticated;
grant execute on function public.find_online_match(text) to authenticated;
grant execute on function public.start_online_game(uuid) to authenticated;
grant execute on function public.cast_online_vote(uuid, uuid) to authenticated;
grant select on public.game_rooms, public.room_players, public.player_secrets, public.room_messages to authenticated;
grant insert on public.room_messages to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'game_rooms') then
    alter publication supabase_realtime add table public.game_rooms;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'room_players') then
    alter publication supabase_realtime add table public.room_players;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'room_messages') then
    alter publication supabase_realtime add table public.room_messages;
  end if;
end $$;
