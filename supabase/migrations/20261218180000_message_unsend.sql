alter table public.messages
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid;

create or replace function public.unsend_message(msg_id uuid)
returns public.messages
language plpgsql
security definer
set search_path = public
as $$
declare
  msg public.messages;
begin
  select * into msg from public.messages where id = msg_id for update;
  if not found then
    raise exception 'That message was not found.';
  end if;
  if msg.sender_id <> auth.uid() then
    raise exception 'You can only unsend your own messages.';
  end if;
  if not public.is_conversation_member(msg.conversation_id) then
    raise exception 'You are not a member of this conversation.';
  end if;
  update public.messages
     set body = '',
         kind = 'unsent',
         meta = '{}'::jsonb,
         file_id = null,
         reply_to_id = null,
         deleted_at = now(),
         deleted_by = auth.uid()
   where id = msg_id
   returning * into msg;
  return msg;
end;
$$;

revoke all on function public.unsend_message(uuid) from public;
grant execute on function public.unsend_message(uuid) to authenticated;
