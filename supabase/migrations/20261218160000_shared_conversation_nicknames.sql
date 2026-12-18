-- Nicknames are shared inside one conversation. Any member can rename any member;
-- the names never change the global profile or appear in other conversations.

drop table if exists public.conversation_nicknames;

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
  target_id := coalesce(target_id, me);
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

  update public.conversation_members
    set nickname = clean
    where conversation_id = cid and user_id = target_id;
end;
$$;

grant execute on function public.set_conversation_nickname(uuid, uuid, text) to authenticated;

notify pgrst, 'reload schema';
