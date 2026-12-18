-- Grant API roles access to the story interaction tables.
-- RLS policies still decide which rows each signed-in user can read or change.

grant select, insert, update, delete on public.story_reactions to authenticated;
grant select, insert, update on public.story_views to authenticated;

grant all on public.story_reactions to service_role;
grant all on public.story_views to service_role;
