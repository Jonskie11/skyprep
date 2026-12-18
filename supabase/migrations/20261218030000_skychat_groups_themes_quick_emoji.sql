-- Group conversations, shared quick reactions, and blocking for SkyChat.

alter table public.conversations
  add column if not exists kind text not null default 'direct',
  add column if not exists name text,
  add column if not exists photo text,
  add column if not exists quick_emoji text not null default '❤️';

create table if not exists public.blocked_users (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocked_users enable row level security;

drop policy if exists blocked_users_read on public.blocked_users;
create policy blocked_users_read on public.blocked_users
  for select to authenticated using (blocker_id = auth.uid());

drop policy if exists blocked_users_read_incoming on public.blocked_users;
create policy blocked_users_read_incoming on public.blocked_users
  for select to authenticated using (blocked_id = auth.uid());

drop policy if exists blocked_users_insert on public.blocked_users;
create policy blocked_users_insert on public.blocked_users
  for insert to authenticated with check (blocker_id = auth.uid());

drop policy if exists blocked_users_delete on public.blocked_users;
create policy blocked_users_delete on public.blocked_users
  for delete to authenticated using (blocker_id = auth.uid());

grant select, insert, delete on public.blocked_users to authenticated;

create or replace function public.create_group_conversation(group_name text, member_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  cid uuid;
  ids uuid[];
begin
  if me is null then
    raise exception 'Sign in to start a chat.';
  end if;
  ids := array(
    select distinct x
    from unnest(coalesce(member_ids, '{}'::uuid[])) as x
    where x is not null and x <> me
  );
  if coalesce(array_length(ids, 1), 0) < 1 then
    raise exception 'Choose at least one study buddy.';
  end if;
  if exists (
    select 1 from unnest(ids) as x
    where not exists (select 1 from public.profiles p where p.id = x)
  ) then
    raise exception 'One of those accounts was not found.';
  end if;
  insert into public.conversations (created_by, kind, name)
  values (me, 'group', coalesce(nullif(btrim(group_name), ''), 'Study group'))
  returning id into cid;
  insert into public.conversation_members (conversation_id, user_id)
  select cid, x from unnest(array_append(ids, me)) as x;
  return cid;
end;
$$;

create or replace function public.leave_conversation(cid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  conversation_kind text;
  remaining integer;
begin
  if me is null or not public.is_conversation_member(cid) then
    raise exception 'Not your conversation.';
  end if;
  select kind into conversation_kind from public.conversations where id = cid;
  if conversation_kind is distinct from 'group' then
    raise exception 'Use delete chat to leave a private conversation.';
  end if;
  delete from public.conversation_members where conversation_id = cid and user_id = me;
  select count(*) into remaining from public.conversation_members where conversation_id = cid;
  if remaining = 0 then
    delete from public.conversations where id = cid;
  else
    update public.conversations
      set created_by = (select user_id from public.conversation_members where conversation_id = cid limit 1)
      where id = cid and created_by = me;
  end if;
end;
$$;

grant execute on function public.create_group_conversation(text, uuid[]) to authenticated;
grant execute on function public.leave_conversation(uuid) to authenticated;
