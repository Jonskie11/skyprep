-- SkyChat / SkyPrep Supabase backend.
-- Run this once in the Supabase SQL Editor, then enable Google under
-- Authentication > Providers and add your static-site URLs under URL Configuration.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text,
  avatar_url text not null default '',
  accent text not null default 'sky',
  buddy_code text unique,
  public_jwk jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles(id) on delete set null,
  theme jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  bucket text not null default 'chat-files',
  path text not null,
  original_name text not null,
  mime text not null default 'application/octet-stream',
  size bigint not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '',
  kind text not null default 'text',
  meta jsonb not null default '{}'::jsonb,
  reply_to_id uuid references public.messages(id) on delete set null,
  forwarded boolean not null default false,
  file_id uuid references public.files(id) on delete set null,
  delivered_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'text',
  text text not null default '',
  caption text not null default '',
  gif_url text not null default '',
  music_url text not null default '',
  music_title text not null default '',
  background text not null default 'sky',
  file_id uuid references public.files(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.study_materials (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  original_name text not null,
  mime text not null default 'application/octet-stream',
  size bigint not null default 0,
  bucket text not null default 'study-materials',
  path text not null,
  source_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.study_results (
  id text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null,
  score integer not null default 0,
  total integer not null default 0,
  taken_at timestamptz not null,
  synced_at timestamptz not null default now()
);

create table if not exists public.study_attempts (
  id text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null,
  mode text not null default 'practice',
  score integer not null default 0,
  total integer not null default 0,
  taken_at timestamptz not null,
  synced_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb
);

create table if not exists public.study_questions (
  id text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  subject_id text not null,
  source_id text,
  created_at timestamptz not null,
  synced_at timestamptz not null default now(),
  payload jsonb not null
);

create table if not exists public.study_subjects (
  id text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  created_at timestamptz not null,
  synced_at timestamptz not null default now(),
  payload jsonb not null
);

create table if not exists public.study_ai_conversations (
  id text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default '',
  created_at timestamptz not null,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now(),
  payload jsonb not null
);

create table if not exists public.study_deletions (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  target_id text not null,
  deleted_at timestamptz not null default now(),
  primary key (owner_id, kind, target_id)
);

create index if not exists idx_messages_conversation on public.messages(conversation_id, created_at);
create index if not exists idx_members_user on public.conversation_members(user_id);
create index if not exists idx_stories_created on public.stories(created_at);
create index if not exists idx_study_attempts_owner on public.study_attempts(owner_id, taken_at);
create index if not exists idx_study_questions_owner on public.study_questions(owner_id, created_at);
create index if not exists idx_study_subjects_owner on public.study_subjects(owner_id, created_at);
create index if not exists idx_study_ai_owner on public.study_ai_conversations(owner_id, updated_at);
create index if not exists idx_study_deletions_owner on public.study_deletions(owner_id, deleted_at);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_conversation_member(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = cid and user_id = auth.uid()
  );
$$;

create or replace function public.shares_conversation_with(other_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members mine
    join public.conversation_members theirs on theirs.conversation_id = mine.conversation_id
    where mine.user_id = auth.uid() and theirs.user_id = other_id
  );
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.conversations set updated_at = now() where id = old.conversation_id;
  else
    update public.conversations set updated_at = now() where id = new.conversation_id;
  end if;
  return null;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_code text;
begin
  v_name := coalesce(
    nullif(new.raw_user_meta_data->>'name', ''),
    nullif(new.raw_user_meta_data->>'full_name', ''),
    split_part(coalesce(new.email, 'friend'), '@', 1)
  );
  loop
    v_code := 'SKY' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.profiles where buddy_code = v_code);
  end loop;
  insert into public.profiles (id, name, email, avatar_url, buddy_code)
  values (
    new.id,
    left(v_name, 80),
    new.email,
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', ''),
    v_code
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists conversations_updated_at on public.conversations;
create trigger conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert or delete on public.messages
  for each row execute function public.touch_conversation();

-- Backfill profiles for users who signed up before this migration.
insert into public.profiles (id, name, email, avatar_url, buddy_code)
select
  u.id,
  left(coalesce(
    nullif(u.raw_user_meta_data->>'name', ''),
    nullif(u.raw_user_meta_data->>'full_name', ''),
    split_part(coalesce(u.email, 'friend'), '@', 1)
  ), 80),
  u.email,
  coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture', ''),
  'SKY' || upper(substr(md5(u.id::text), 1, 8))
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

create or replace function public.create_direct_conversation(peer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  cid uuid;
begin
  if me is null then
    raise exception 'Sign in to start a chat.';
  end if;
  if peer_id = me then
    raise exception 'That is your own account.';
  end if;
  if not exists (select 1 from public.profiles where id = peer_id) then
    raise exception 'That account was not found.';
  end if;
  select c.id into cid
  from public.conversations c
  join public.conversation_members a on a.conversation_id = c.id and a.user_id = me
  join public.conversation_members b on b.conversation_id = c.id and b.user_id = peer_id
  where (select count(*) from public.conversation_members x where x.conversation_id = c.id) = 2
  limit 1;
  if cid is null then
    insert into public.conversations (created_by) values (me) returning id into cid;
    insert into public.conversation_members (conversation_id, user_id)
    values (cid, me), (cid, peer_id);
  end if;
  return cid;
end;
$$;

create or replace function public.mark_conversation_read(cid uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  at timestamptz := now();
begin
  if not public.is_conversation_member(cid) then
    raise exception 'Not your conversation.';
  end if;
  update public.messages
    set delivered_at = coalesce(delivered_at, at),
        read_at = at
    where conversation_id = cid and sender_id <> me and read_at is null;
  update public.conversation_members
    set last_read_at = at
    where conversation_id = cid and user_id = me;
  return at;
end;
$$;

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
begin
  select conversation_id into cid from public.messages where id = msg_id;
  if cid is null or not public.is_conversation_member(cid) then
    raise exception 'Not your conversation.';
  end if;
  if toggle_reaction.emoji not in ('👍','❤️','😂','😮','😢','🙏','🔥','🎉','💯','👏','😍','🤔') then
    raise exception 'Unsupported reaction.';
  end if;
  select r.emoji into existing from public.message_reactions r where r.message_id = msg_id and r.user_id = me;
  if existing = toggle_reaction.emoji then
    delete from public.message_reactions where message_id = msg_id and user_id = me;
  else
    insert into public.message_reactions (message_id, user_id, emoji)
    values (msg_id, me, toggle_reaction.emoji)
    on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
end;
$$;

grant execute on function public.is_conversation_member(uuid) to authenticated;
grant execute on function public.shares_conversation_with(uuid) to authenticated;
grant execute on function public.create_direct_conversation(uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.toggle_reaction(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.files enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;
alter table public.stories enable row level security;
alter table public.study_materials enable row level security;
alter table public.study_results enable row level security;
alter table public.study_attempts enable row level security;
alter table public.study_questions enable row level security;
alter table public.study_subjects enable row level security;
alter table public.study_ai_conversations enable row level security;
alter table public.study_deletions enable row level security;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles
  for select to authenticated using (true);
drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert to authenticated with check (id = auth.uid());
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists conversations_read on public.conversations;
create policy conversations_read on public.conversations
  for select to authenticated using (public.is_conversation_member(id));
drop policy if exists conversations_insert on public.conversations;
create policy conversations_insert on public.conversations
  for insert to authenticated with check (created_by = auth.uid());
drop policy if exists conversations_update on public.conversations;
create policy conversations_update on public.conversations
  for update to authenticated using (public.is_conversation_member(id));
drop policy if exists conversations_delete on public.conversations;
create policy conversations_delete on public.conversations
  for delete to authenticated using (public.is_conversation_member(id));

drop policy if exists members_read on public.conversation_members;
create policy members_read on public.conversation_members
  for select to authenticated using (public.is_conversation_member(conversation_id));
drop policy if exists members_update_self on public.conversation_members;
create policy members_update_self on public.conversation_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages
  for select to authenticated using (public.is_conversation_member(conversation_id));
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));
drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages
  for delete to authenticated using (sender_id = auth.uid() and public.is_conversation_member(conversation_id));

drop policy if exists reactions_read on public.message_reactions;
create policy reactions_read on public.message_reactions
  for select to authenticated using (
    exists (
      select 1 from public.messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );
drop policy if exists reactions_insert on public.message_reactions;
create policy reactions_insert on public.message_reactions
  for insert to authenticated with check (
    user_id = auth.uid() and exists (
      select 1 from public.messages m
      where m.id = message_id and public.is_conversation_member(m.conversation_id)
    )
  );
drop policy if exists reactions_delete on public.message_reactions;
create policy reactions_delete on public.message_reactions
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists files_read on public.files;
create policy files_read on public.files
  for select to authenticated using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.messages m
      where m.file_id = public.files.id and public.is_conversation_member(m.conversation_id)
    )
    or exists (
      select 1 from public.stories s
      where s.file_id = public.files.id and (s.owner_id = auth.uid() or public.shares_conversation_with(s.owner_id))
    )
  );
drop policy if exists files_insert on public.files;
create policy files_insert on public.files
  for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists files_delete on public.files;
create policy files_delete on public.files
  for delete to authenticated using (owner_id = auth.uid());

drop policy if exists stories_read on public.stories;
create policy stories_read on public.stories
  for select to authenticated using (owner_id = auth.uid() or public.shares_conversation_with(owner_id));
drop policy if exists stories_insert on public.stories;
create policy stories_insert on public.stories
  for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists stories_delete on public.stories;
create policy stories_delete on public.stories
  for delete to authenticated using (owner_id = auth.uid());

drop policy if exists study_materials_owner on public.study_materials;
create policy study_materials_owner on public.study_materials
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists study_results_owner on public.study_results;
create policy study_results_owner on public.study_results
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists study_attempts_owner on public.study_attempts;
create policy study_attempts_owner on public.study_attempts
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists study_questions_owner on public.study_questions;
create policy study_questions_owner on public.study_questions
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists study_subjects_owner on public.study_subjects;
create policy study_subjects_owner on public.study_subjects
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists study_ai_owner on public.study_ai_conversations;
create policy study_ai_owner on public.study_ai_conversations
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists study_deletions_owner on public.study_deletions;
create policy study_deletions_owner on public.study_deletions
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter table public.messages replica identity full;
alter table public.message_reactions replica identity full;
alter table public.conversations replica identity full;
alter table public.conversation_members replica identity full;
alter table public.stories replica identity full;
alter table public.profiles replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.message_reactions;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.conversations;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.conversation_members;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.stories;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values
  ('chat-files', 'chat-files', false, 262144000),
  ('story-media', 'story-media', false, 52428800),
  ('study-materials', 'study-materials', false, 262144000)
on conflict (id) do update set public = false;

drop policy if exists chat_files_read on storage.objects;
create policy chat_files_read on storage.objects
  for select to authenticated using (
    bucket_id = 'chat-files'
    and exists (
      select 1 from public.conversation_members m
      where m.user_id = auth.uid()
        and m.conversation_id::text = (storage.foldername(name))[1]
    )
  );
drop policy if exists chat_files_insert on storage.objects;
create policy chat_files_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chat-files'
    and exists (
      select 1 from public.conversation_members m
      where m.user_id = auth.uid()
        and m.conversation_id::text = (storage.foldername(name))[1]
    )
  );
drop policy if exists chat_files_delete on storage.objects;
create policy chat_files_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-files'
    and exists (
      select 1 from public.conversation_members m
      where m.user_id = auth.uid()
        and m.conversation_id::text = (storage.foldername(name))[1]
    )
  );

drop policy if exists story_media_read on storage.objects;
create policy story_media_read on storage.objects
  for select to authenticated using (
    bucket_id = 'story-media'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.stories s
        where s.owner_id::text = (storage.foldername(name))[1]
          and public.shares_conversation_with(s.owner_id)
      )
    )
  );
drop policy if exists story_media_insert on storage.objects;
create policy story_media_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'story-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists story_media_delete on storage.objects;
create policy story_media_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'story-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists study_materials_read on storage.objects;
create policy study_materials_read on storage.objects
  for select to authenticated using (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists study_materials_insert on storage.objects;
create policy study_materials_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists study_materials_delete on storage.objects;
create policy study_materials_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Private Broadcast channels for typing indicators and WebRTC call signaling.
-- Topic format: skychat:<conversation-uuid>
drop policy if exists skychat_broadcast_read on realtime.messages;
create policy skychat_broadcast_read on realtime.messages
  for select to authenticated using (
    realtime.messages.extension = 'broadcast'
    and realtime.topic() ~ '^skychat:[0-9a-f-]{36}$'
    and public.is_conversation_member(substr(realtime.topic(), 9)::uuid)
  );
drop policy if exists skychat_broadcast_write on realtime.messages;
create policy skychat_broadcast_write on realtime.messages
  for insert to authenticated with check (
    realtime.messages.extension = 'broadcast'
    and realtime.topic() ~ '^skychat:[0-9a-f-]{36}$'
    and public.is_conversation_member(substr(realtime.topic(), 9)::uuid)
  );

grant execute on function public.is_conversation_member(uuid) to authenticated;
grant execute on function public.shares_conversation_with(uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.toggle_reaction(uuid, text) to authenticated;
grant execute on function public.create_direct_conversation(uuid) to authenticated;

-- Supabase grants API roles access to public tables; RLS still decides every row.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
