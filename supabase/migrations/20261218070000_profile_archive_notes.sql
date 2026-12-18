-- Conversation archiving, richer profiles, profile covers, and profile notes.

alter table public.conversation_members
  add column if not exists archived_at timestamptz;

alter table public.profiles
  add column if not exists cover_url text not null default '';
alter table public.profiles
  add column if not exists bio text not null default '';
alter table public.profiles
  add column if not exists school text not null default '';
alter table public.profiles
  add column if not exists course text not null default '';
alter table public.profiles
  add column if not exists note text not null default '';
alter table public.profiles
  add column if not exists note_privacy text not null default 'buddies';
alter table public.profiles
  add column if not exists show_email boolean not null default true;
alter table public.profiles
  add column if not exists show_bio boolean not null default true;
alter table public.profiles
  add column if not exists show_school boolean not null default true;
alter table public.profiles
  add column if not exists show_course boolean not null default true;

create index if not exists idx_members_archived
  on public.conversation_members(user_id, archived_at);

create table if not exists public.profile_note_reactions (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, user_id)
);

create table if not exists public.profile_note_replies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_profile_note_replies_owner
  on public.profile_note_replies(owner_id, created_at);

create or replace function public.can_view_profile_note(target_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = target_id
      and (
        p.id = auth.uid()
        or (
          p.note <> ''
          and p.note_privacy = 'buddies'
          and public.shares_conversation_with(p.id)
        )
      )
  );
$$;

alter table public.profile_note_reactions enable row level security;
alter table public.profile_note_replies enable row level security;

drop policy if exists profile_note_reactions_read on public.profile_note_reactions;
create policy profile_note_reactions_read on public.profile_note_reactions
  for select to authenticated using (public.can_view_profile_note(owner_id));

drop policy if exists profile_note_reactions_insert on public.profile_note_reactions;
create policy profile_note_reactions_insert on public.profile_note_reactions
  for insert to authenticated with check (
    user_id = auth.uid() and public.can_view_profile_note(owner_id)
  );

drop policy if exists profile_note_reactions_update on public.profile_note_reactions;
create policy profile_note_reactions_update on public.profile_note_reactions
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_profile_note(owner_id));

drop policy if exists profile_note_reactions_delete on public.profile_note_reactions;
create policy profile_note_reactions_delete on public.profile_note_reactions
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists profile_note_replies_read on public.profile_note_replies;
create policy profile_note_replies_read on public.profile_note_replies
  for select to authenticated using (public.can_view_profile_note(owner_id));

drop policy if exists profile_note_replies_insert on public.profile_note_replies;
create policy profile_note_replies_insert on public.profile_note_replies
  for insert to authenticated with check (
    author_id = auth.uid() and public.can_view_profile_note(owner_id)
  );

drop policy if exists profile_note_replies_delete on public.profile_note_replies;
create policy profile_note_replies_delete on public.profile_note_replies
  for delete to authenticated using (author_id = auth.uid() or owner_id = auth.uid());

grant execute on function public.can_view_profile_note(uuid) to authenticated;
grant select, insert, update, delete on public.profile_note_reactions to authenticated;
grant select, insert, delete on public.profile_note_replies to authenticated;
grant select, update on public.conversation_members to authenticated;
grant all on public.profile_note_reactions to service_role;
grant all on public.profile_note_replies to service_role;
