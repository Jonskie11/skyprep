-- Story overlays, reactions, views, and audience privacy.

alter table public.stories add column if not exists overlays jsonb not null default '[]'::jsonb;
alter table public.stories add column if not exists audience text not null default 'buddies';
alter table public.stories add column if not exists audience_ids uuid[] not null default '{}';

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

create table if not exists public.story_reactions (
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);

create index if not exists idx_story_views_story on public.story_views(story_id, viewed_at desc);
create index if not exists idx_story_reactions_story on public.story_reactions(story_id, created_at desc);

create or replace function public.can_view_story(sid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.stories s
    where s.id = sid
      and (
        s.owner_id = auth.uid()
        or (s.audience = 'buddies' and public.shares_conversation_with(s.owner_id))
        or (s.audience = 'selected' and auth.uid() = any(s.audience_ids))
      )
  );
$$;

drop policy if exists stories_read on public.stories;
create policy stories_read on public.stories
  for select to authenticated using (
    owner_id = auth.uid()
    or (audience = 'buddies' and public.shares_conversation_with(owner_id))
    or (audience = 'selected' and auth.uid() = any(audience_ids))
  );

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
      where s.file_id = public.files.id
        and (
          s.owner_id = auth.uid()
          or (s.audience = 'buddies' and public.shares_conversation_with(s.owner_id))
          or (s.audience = 'selected' and auth.uid() = any(s.audience_ids))
        )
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
          and (
            s.owner_id = auth.uid()
            or (s.audience = 'buddies' and public.shares_conversation_with(s.owner_id))
            or (s.audience = 'selected' and auth.uid() = any(s.audience_ids))
          )
      )
    )
  );

alter table public.story_views enable row level security;
alter table public.story_reactions enable row level security;

drop policy if exists story_views_read on public.story_views;
create policy story_views_read on public.story_views
  for select to authenticated using (
    user_id = auth.uid()
    or exists (
      select 1 from public.stories s
      where s.id = story_id and s.owner_id = auth.uid()
    )
  );
drop policy if exists story_views_insert on public.story_views;
create policy story_views_insert on public.story_views
  for insert to authenticated with check (
    user_id = auth.uid() and public.can_view_story(story_id)
  );
drop policy if exists story_views_update on public.story_views;
create policy story_views_update on public.story_views
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_story(story_id));

drop policy if exists story_reactions_read on public.story_reactions;
create policy story_reactions_read on public.story_reactions
  for select to authenticated using (
    user_id = auth.uid()
    or exists (
      select 1 from public.stories s
      where s.id = story_id and s.owner_id = auth.uid()
    )
  );
drop policy if exists story_reactions_insert on public.story_reactions;
create policy story_reactions_insert on public.story_reactions
  for insert to authenticated with check (
    user_id = auth.uid() and public.can_view_story(story_id)
  );
drop policy if exists story_reactions_update on public.story_reactions;
create policy story_reactions_update on public.story_reactions
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_view_story(story_id));
drop policy if exists story_reactions_delete on public.story_reactions;
create policy story_reactions_delete on public.story_reactions
  for delete to authenticated using (user_id = auth.uid());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.story_views;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.story_reactions;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
