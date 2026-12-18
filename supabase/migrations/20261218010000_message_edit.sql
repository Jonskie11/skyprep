alter table public.messages
  add column if not exists edited_at timestamptz;

create or replace function public.edit_message(msg_id uuid, new_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  msg public.messages;
  next_body text := btrim(coalesce(new_body, ''));
begin
  select * into msg from public.messages where id = msg_id for update;
  if not found then
    raise exception 'That message was not found.';
  end if;
  if msg.sender_id <> me then
    raise exception 'You can only edit your own messages.';
  end if;
  if not public.is_conversation_member(msg.conversation_id) then
    raise exception 'Not your conversation.';
  end if;
  if msg.kind <> 'text' then
    raise exception 'Only text messages can be edited.';
  end if;
  if msg.created_at < now() - interval '10 minutes' then
    raise exception 'Messages can only be edited within 10 minutes of sending.';
  end if;
  if next_body = '' then
    raise exception 'A message cannot be empty.';
  end if;
  if char_length(next_body) > 20000 then
    raise exception 'Keep the message under 20,000 characters.';
  end if;
  if next_body = msg.body then
    return;
  end if;
  update public.messages
    set body = next_body,
        edited_at = now()
    where id = msg_id;
end;
$$;

revoke all on function public.edit_message(uuid, text) from public;
revoke all on function public.edit_message(uuid, text) from anon;
grant execute on function public.edit_message(uuid, text) to authenticated;
