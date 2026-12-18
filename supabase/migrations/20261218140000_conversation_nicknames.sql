-- Per-conversation nicknames.
-- conversation_members.nickname: the member's chosen name in that conversation.
-- conversation_nicknames: a viewer-private alias for another member in that conversation.

alter table public.conversation_members
  add column if not exists nickname text not null default '';

create table if not exists public.conversation_nicknames (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  set_by_user_id uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid not null references public.profiles(id) on delete cascade,
  nickname text not null,
  updated_at timestamptz not null default now(),
  primary key (conversation_id, set_by_user_id, target_user_id)
);

create index if not exists idx_conversation_nicknames_viewer
  on public.conversation_nicknames(set_by_user_id, conversation_id);

alter table public.conversation_nicknames enable row level security;

drop policy if exists conversation_nicknames_read on public.conversation_nicknames;
create policy conversation_nicknames_read on public.conversation_nicknames
  for select to authenticated
  using (set_by_user_id = auth.uid());

drop policy if exists conversation_nicknames_write on public.conversation_nicknames;
create policy conversation_nicknames_write on public.conversation_nicknames
  for all to authenticated
  using (set_by_user_id = auth.uid())
  with check (
    set_by_user_id = auth.uid()
    and public.is_conversation_member(conversation_id)
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id = conversation_nicknames.conversation_id
        and m.user_id = conversation_nicknames.target_user_id
    )
  );

create or replace function public.set_conversation_nickname(
  cid uuid,
  target_id uuid,
  nickname text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  clean text;
begin
  if me is null then
    raise exception 'Sign in to change nicknames.';
  end if;
  if not exists (
    select 1 from public.conversation_members
    where conversation_id = cid and user_id = me
  ) then
    raise exception 'Not your conversation.';
  end if;
  if not exists (
    select 1 from public.conversation_members
    where conversation_id = cid and user_id = target_id
  ) then
    raise exception 'That person is not in this conversation.';
  end if;

  clean := btrim(regexp_replace(coalesce(nickname, ''), '\s+', ' ', 'g'));
  if length(clean) > 40 then
    raise exception 'Keep nicknames to 40 characters or fewer.';
  end if;

  if target_id = me then
    update public.conversation_members
      set nickname = clean
      where conversation_id = cid and user_id = me;
  elsif clean = '' then
    delete from public.conversation_nicknames
      where conversation_id = cid
        and set_by_user_id = me
        and target_user_id = target_id;
  else
    insert into public.conversation_nicknames
      (conversation_id, set_by_user_id, target_user_id, nickname, updated_at)
    values (cid, me, target_id, clean, now())
    on conflict (conversation_id, set_by_user_id, target_user_id)
    do update set nickname = excluded.nickname, updated_at = now();
  end if;
end;
$$;

grant execute on function public.set_conversation_nickname(uuid, uuid, text) to authenticated;
grant select, insert, update, delete on public.conversation_nicknames to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.conversation_nicknames;
exception
  when duplicate_object then null;
end $$;

notify pgrst, 'reload schema';
