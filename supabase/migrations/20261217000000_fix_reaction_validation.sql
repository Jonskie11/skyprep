create or replace function public.toggle_reaction(msg_id uuid, emoji text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  cid uuid;
  existing text;
  normalized text := replace(coalesce(emoji, ''), chr(65039), '');
begin
  select conversation_id into cid from public.messages where id = msg_id;
  if cid is null or not public.is_conversation_member(cid) then
    raise exception 'Not your conversation.';
  end if;
  if normalized not in ('👍','❤','😂','😮','😢','🙏','🔥','🎉','💯','👏','😍','🤔') then
    raise exception 'Unsupported reaction.';
  end if;
  select r.emoji into existing from public.message_reactions r where r.message_id = msg_id and r.user_id = me;
  if existing = emoji then
    delete from public.message_reactions where message_id = msg_id and user_id = me;
  else
    insert into public.message_reactions (message_id, user_id, emoji)
    values (msg_id, me, emoji)
    on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
end;
$$;

grant execute on function public.toggle_reaction(uuid, text) to authenticated;
