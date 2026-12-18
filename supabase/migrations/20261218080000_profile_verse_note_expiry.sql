-- Profile memory verse, editable profile photo, and 24-hour profile notes.

alter table public.profiles
  add column if not exists memory_verse text not null default '';
alter table public.profiles
  add column if not exists note_expires_at timestamptz;
alter table public.profiles
  add column if not exists show_verse boolean not null default true;

create table if not exists public.skyprep_migration_state (
  name text primary key,
  applied_at timestamptz not null default now()
);
alter table public.skyprep_migration_state enable row level security;

do $$
begin
  if not exists (
    select 1 from public.skyprep_migration_state
    where name = 'profile_note_to_bio_20261218'
  ) then
    -- The old permanent "profile note" becomes the permanent about section.
    update public.profiles
      set bio = case when coalesce(bio, '') = '' then coalesce(note, '') else bio end
      where coalesce(note, '') <> '';

    delete from public.profile_note_reactions;
    delete from public.profile_note_replies;

    update public.profiles
      set note = '',
          note_privacy = 'buddies',
          note_expires_at = null
      where coalesce(note, '') <> '';

    insert into public.skyprep_migration_state(name)
      values ('profile_note_to_bio_20261218');
  end if;
end $$;

create or replace function public.set_profile_note_expiry()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(new.note, '') <> '' then
      new.note_expires_at = now() + interval '24 hours';
    else
      new.note_expires_at = null;
    end if;
  elsif new.note is distinct from old.note then
    if coalesce(new.note, '') = '' then
      new.note_expires_at = null;
    else
      new.note_expires_at = now() + interval '24 hours';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profile_note_expiry on public.profiles;
create trigger profile_note_expiry
  before insert or update of note on public.profiles
  for each row execute function public.set_profile_note_expiry();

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
          and (p.note_expires_at is null or p.note_expires_at > now())
          and p.note_privacy = 'buddies'
          and public.shares_conversation_with(p.id)
        )
      )
  );
$$;

grant execute on function public.can_view_profile_note(uuid) to authenticated;
