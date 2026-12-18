alter table public.conversation_members
  add column if not exists typing_at timestamptz;

notify pgrst, 'reload schema';
