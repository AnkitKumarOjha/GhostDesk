-- RLS: every table scoped through workspace ownership (SPEC §7).
-- The app's own server code connects as the table owner and is not subject to
-- these policies; they lock down the Supabase PostgREST surface (anon /
-- authenticated keys). Public token routes (approval page, report share) are
-- served by server code only — no policies grant anon any access.

-- Helper: workspaces owned by the calling auth user.
create or replace function public.user_workspace_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.workspaces where owner_user_id = (select auth.uid());
$$;
--> statement-breakpoint

alter table "users" enable row level security;--> statement-breakpoint
create policy "users_select_own" on "users"
  for select to authenticated
  using (id = (select auth.uid()));--> statement-breakpoint
create policy "users_update_own" on "users"
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));--> statement-breakpoint

alter table "workspaces" enable row level security;--> statement-breakpoint
create policy "workspaces_owner_all" on "workspaces"
  for all to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));--> statement-breakpoint

alter table "clients" enable row level security;--> statement-breakpoint
create policy "clients_workspace_all" on "clients"
  for all to authenticated
  using (workspace_id in (select public.user_workspace_ids()))
  with check (workspace_id in (select public.user_workspace_ids()));--> statement-breakpoint

alter table "client_posts" enable row level security;--> statement-breakpoint
create policy "client_posts_workspace_all" on "client_posts"
  for all to authenticated
  using (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "voice_specs" enable row level security;--> statement-breakpoint
create policy "voice_specs_workspace_all" on "voice_specs"
  for all to authenticated
  using (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "posts" enable row level security;--> statement-breakpoint
create policy "posts_workspace_all" on "posts"
  for all to authenticated
  using (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "status_history" enable row level security;--> statement-breakpoint
create policy "status_history_workspace_all" on "status_history"
  for all to authenticated
  using (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "approval_links" enable row level security;--> statement-breakpoint
create policy "approval_links_workspace_all" on "approval_links"
  for all to authenticated
  using (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "approvals" enable row level security;--> statement-breakpoint
create policy "approvals_workspace_all" on "approvals"
  for all to authenticated
  using (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "post_comments" enable row level security;--> statement-breakpoint
create policy "post_comments_workspace_all" on "post_comments"
  for all to authenticated
  using (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "nudges" enable row level security;--> statement-breakpoint
create policy "nudges_workspace_all" on "nudges"
  for all to authenticated
  using (approval_link_id in (
    select al.id from public.approval_links al
    join public.posts p on p.id = al.post_id
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (approval_link_id in (
    select al.id from public.approval_links al
    join public.posts p on p.id = al.post_id
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "edit_diffs" enable row level security;--> statement-breakpoint
create policy "edit_diffs_workspace_all" on "edit_diffs"
  for all to authenticated
  using (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "metrics" enable row level security;--> statement-breakpoint
create policy "metrics_workspace_all" on "metrics"
  for all to authenticated
  using (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (post_id in (
    select p.id from public.posts p
    join public.clients c on c.id = p.client_id
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "reports" enable row level security;--> statement-breakpoint
create policy "reports_workspace_all" on "reports"
  for all to authenticated
  using (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ))
  with check (client_id in (
    select c.id from public.clients c
    where c.workspace_id in (select public.user_workspace_ids())
  ));--> statement-breakpoint

alter table "events" enable row level security;--> statement-breakpoint
create policy "events_workspace_select" on "events"
  for select to authenticated
  using (workspace_id in (select public.user_workspace_ids()));--> statement-breakpoint

alter table "subscriptions" enable row level security;--> statement-breakpoint
create policy "subscriptions_workspace_select" on "subscriptions"
  for select to authenticated
  using (workspace_id in (select public.user_workspace_ids()));--> statement-breakpoint

alter table "ai_blacklist" enable row level security;--> statement-breakpoint
create policy "ai_blacklist_read_all" on "ai_blacklist"
  for select to authenticated
  using (true);
