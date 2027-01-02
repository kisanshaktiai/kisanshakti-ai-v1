-- Farmer community: one all-India feed, verified identity, one writer.
--
-- Found before this change (live project, 2027-01-02, as the app's own role):
--   * posting, deleting, saving and liking all fail with 42501: the policies call get_header_/get_jwt_ helpers and the
--     toggle functions are not executable by anon, which is the role the farmer app uses;
--   * comments fail with 42703: the app reads is_deleted / parent_id, which do not exist;
--   * groups fail with 42501; a crop group's chat also breaks the foreign key to group_chats;
--   * published posts of every tenant can be read with the public key and no login, while the policies for changing
--     a post trust the x-farmer-id header that the caller writes himself.
--
-- After it:
--   * who is asking always comes from the session token (get_current_farmer_id), never from a header or an argument;
--   * reads go through community_* functions that return only what the screen shows (never a phone number, tenant or
--     land id), for farmers of every tenant;
--   * text is written only by the community-moderate edge function (service role), after moderation;
--   * counters are kept by triggers.
--
-- Nothing is deleted: no table, row or function is dropped. Every statement can be run again.

-- 1. Columns -----------------------------------------------------------------------------------------------------------
alter table public.post_comments add column if not exists is_hidden boolean not null default false;
alter table public.group_chat_messages add column if not exists is_hidden boolean not null default false;
alter table public.group_chat_messages add column if not exists language_code text;
alter table public.group_chat_messages add column if not exists translations jsonb not null default '{}'::jsonb;
alter table public.group_chats add column if not exists language_code text;
alter table public.group_chats add column if not exists translations jsonb not null default '{}'::jsonb;

create index if not exists idx_social_posts_feed on public.social_posts (created_at desc, id desc) where is_published;
create index if not exists idx_post_comments_thread on public.post_comments (post_id, created_at) where not is_hidden;
create index if not exists idx_group_chat_messages_thread on public.group_chat_messages (group_id, created_at desc) where not is_hidden;

-- 2. Counters ----------------------------------------------------------------------------------------------------------
create or replace function public.community_sync_post_counts()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_post uuid := case when tg_op = 'DELETE' then old.post_id else new.post_id end;
begin
  if tg_table_name = 'post_reactions' then
    update public.social_posts p set
      helpful_count = r.helpful, tried_count = r.tried, thanks_count = r.thanks
    from (select count(*) filter (where reaction_type = 'helpful')::int helpful,
                 count(*) filter (where reaction_type = 'tried')::int tried,
                 count(*) filter (where reaction_type = 'thanks')::int thanks
          from public.post_reactions where post_id = v_post) r
    where p.id = v_post;
  elsif tg_table_name = 'post_comments' then
    update public.social_posts p
    set comments_count = (select count(*)::int from public.post_comments c where c.post_id = v_post and not c.is_hidden)
    where p.id = v_post;
  elsif tg_table_name = 'post_saves' then
    update public.social_posts p
    set saves_count = (select count(*)::int from public.post_saves s where s.post_id = v_post)
    where p.id = v_post;
  end if;
  return null;
end $$;
revoke all on function public.community_sync_post_counts() from public, anon, authenticated;

create or replace trigger community_reaction_counts after insert or delete on public.post_reactions
  for each row execute function public.community_sync_post_counts();
create or replace trigger community_comment_counts after insert or delete or update of is_hidden on public.post_comments
  for each row execute function public.community_sync_post_counts();
create or replace trigger community_save_counts after insert or delete on public.post_saves
  for each row execute function public.community_sync_post_counts();

-- 3. Internal helpers (not callable from the app) ----------------------------------------------------------------------
-- What other farmers may see about a farmer: name, district, state, verified mark. Nothing else.
create or replace function public.community_author(p_farmer uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', f.id, 'name', f.farmer_name, 'verified', coalesce(f.is_verified, false),
    'district', l.district, 'state', l.state)
  from public.farmers f
  left join lateral (
    select district, state from public.lands
    where farmer_id = f.id and deleted_at is null and district is not null
    order by created_at desc limit 1) l on true
  where f.id = p_farmer
$$;
revoke all on function public.community_author(uuid) from public, anon, authenticated;

-- A crop group is open to every signed-in farmer; a farmer-made group only to its members.
create or replace function public.community_group_open_to(p_group uuid, p_farmer uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_farmer is not null and (
    exists (select 1 from public.crop_groups where id = p_group and is_active)
    or exists (select 1 from public.group_chat_members m join public.group_chats g on g.id = m.group_id
               where m.group_id = p_group and m.farmer_id = p_farmer and g.is_active))
$$;
revoke all on function public.community_group_open_to(uuid, uuid) from public, anon, authenticated;
grant execute on function public.community_group_open_to(uuid, uuid) to service_role;

create or replace function public.community_can_read_group(p_group uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select public.community_group_open_to(p_group, public.get_current_farmer_id()) $$;
revoke all on function public.community_can_read_group(uuid) from public;
grant execute on function public.community_can_read_group(uuid) to anon, authenticated, service_role;

create or replace function public.community_require_farmer()
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := public.get_current_farmer_id();
begin
  if v_me is null then raise exception 'session_required' using errcode = '28000'; end if;
  return v_me;
end $$;
revoke all on function public.community_require_farmer() from public, anon, authenticated;

-- 4. Reads -------------------------------------------------------------------------------------------------------------
create or replace function public.community_feed(
  p_lang text,
  p_scope text default 'all',           -- all | mine | saved
  p_kind text default null,             -- question | experience | practice
  p_tag text default null,
  p_search text default null,
  p_before timestamptz default null,
  p_before_id uuid default null,
  p_limit int default 15)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := public.community_require_farmer();
  v_like text := case when nullif(btrim(p_search), '') is null then null
    else '%' || replace(replace(replace(left(btrim(p_search), 80), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
begin
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc, x.id desc)
    from (
      select p.id, p.created_at, p.content, p.language_code as language,
        p.translations ->> p_lang as translation,
        p.metadata ->> 'kind' as kind,
        case when jsonb_typeof(p.media_urls -> 'images') = 'array' then p.media_urls -> 'images' else '[]'::jsonb end as images,
        coalesce(p.hashtags, '{}') as tags,
        coalesce(p.helpful_count, 0) as helpful, coalesce(p.tried_count, 0) as tried, coalesce(p.thanks_count, 0) as thanks,
        coalesce(p.comments_count, 0) as comments,
        array(select r.reaction_type from public.post_reactions r where r.post_id = p.id and r.farmer_id = v_me) as my_reactions,
        exists (select 1 from public.post_saves s where s.post_id = p.id and s.farmer_id = v_me) as saved,
        p.farmer_id = v_me as mine,
        public.community_author(p.farmer_id) as author
      from public.social_posts p
      where p.is_published and p.status = 'published'
        and (p_before is null or (p.created_at, p.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
        and (p_scope is distinct from 'mine' or p.farmer_id = v_me)
        and (p_scope is distinct from 'saved' or exists (select 1 from public.post_saves s where s.post_id = p.id and s.farmer_id = v_me))
        and (p_kind is null or p.metadata ->> 'kind' = p_kind)
        and (p_tag is null or p.hashtags @> array[p_tag])
        and (v_like is null or p.content ilike v_like or p.translations ->> p_lang ilike v_like
             or exists (select 1 from public.farmers f where f.id = p.farmer_id and f.farmer_name ilike v_like))
        -- A post this farmer reported is not shown to him again.
        and not exists (select 1 from public.post_reports x where x.post_id = p.id and x.farmer_id = v_me)
      order by p.created_at desc, p.id desc
      limit least(greatest(coalesce(p_limit, 15), 1), 30)
    ) x), '[]'::jsonb);
end $$;

create or replace function public.community_comments(p_post uuid, p_lang text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := public.community_require_farmer();
begin
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at, x.id)
    from (
      select c.id, c.created_at, c.content, c.language_code as language, c.translations ->> p_lang as translation,
        c.parent_comment_id as parent_id, c.farmer_id = v_me as mine, public.community_author(c.farmer_id) as author
      from public.post_comments c
      join public.social_posts p on p.id = c.post_id and p.is_published and p.status = 'published'
      where c.post_id = p_post and not c.is_hidden
        and not exists (select 1 from public.content_reports r
                        where r.content_type = 'comment' and r.content_id = c.id and r.reported_by = v_me)
      order by c.created_at desc limit 200
    ) x), '[]'::jsonb);
end $$;

-- Real topics: hashtags farmers used in the last 30 days.
create or replace function public.community_topics(p_limit int default 12)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.community_require_farmer();
  return coalesce((
    select jsonb_agg(jsonb_build_object('tag', t.tag, 'posts', t.posts) order by t.posts desc, t.latest desc)
    from (select h.tag, count(*)::int posts, max(p.created_at) latest
          from public.social_posts p cross join lateral unnest(p.hashtags) h(tag)
          where p.is_published and p.status = 'published' and p.created_at > now() - interval '30 days' and btrim(h.tag) <> ''
          group by h.tag order by posts desc, latest desc
          limit least(greatest(coalesce(p_limit, 12), 1), 30)) t), '[]'::jsonb);
end $$;

create or replace function public.community_groups(p_lang text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := public.community_require_farmer();
begin
  return jsonb_build_object(
    'crop', coalesce((
      select jsonb_agg(row_to_json(g)::jsonb order by g.grown desc, g.recent desc, g.display_order)
      from (
        select cg.id, cg.display_order, cg.group_icon as icon,
          coalesce(nullif(to_jsonb(cg) ->> ('group_name_' || p_lang), ''), cg.group_name) as name,
          (select c.id from public.crops c where c.crop_group_id = cg.id and c.is_active
            order by exists (select 1 from public.lands l where l.farmer_id = v_me and l.deleted_at is null and l.current_crop_id = c.id) desc,
                     c.is_popular desc nulls last, c.display_order nulls last limit 1) as crop_id,
          exists (select 1 from public.lands l join public.crops c on c.id = l.current_crop_id
                  where l.farmer_id = v_me and l.deleted_at is null and c.crop_group_id = cg.id) as grown,
          (select count(*)::int from public.group_chat_messages m
            where m.group_id = cg.id and not m.is_hidden and m.created_at > now() - interval '7 days') as recent
        from public.crop_groups cg where cg.is_active
      ) g), '[]'::jsonb),
    'farmer', coalesce((
      select jsonb_agg(row_to_json(g)::jsonb order by g.member desc, g.recent desc, g.created_at desc)
      from (
        select gc.id, gc.created_at, gc.name, gc.language_code as language, gc.translations ->> p_lang as translation,
          gc.description, gc.avatar_url as icon, coalesce(gc.member_count, 0) as members,
          exists (select 1 from public.group_chat_members m where m.group_id = gc.id and m.farmer_id = v_me) as member,
          (select count(*)::int from public.group_chat_messages m
            where m.group_id = gc.id and not m.is_hidden and m.created_at > now() - interval '7 days') as recent
        from public.group_chats gc
        where gc.is_active and not exists (select 1 from public.crop_groups cg where cg.id = gc.id)
        order by member desc, gc.created_at desc limit 100
      ) g), '[]'::jsonb));
end $$;

create or replace function public.community_group_messages(
  p_group uuid, p_lang text, p_before timestamptz default null, p_limit int default 50)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := public.community_require_farmer();
begin
  if not public.community_group_open_to(p_group, v_me) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at, x.id)
    from (
      select m.id, m.created_at, m.content, m.language_code as language, m.translations ->> p_lang as translation,
        m.farmer_id = v_me as mine, public.community_author(m.farmer_id) as author
      from public.group_chat_messages m
      where m.group_id = p_group and not m.is_hidden and m.message_type <> 'system'
        and (p_before is null or m.created_at < p_before)
        and not exists (select 1 from public.content_reports r
                        where r.content_type = 'group_message' and r.content_id = m.id and r.reported_by = v_me)
      order by m.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 100)
    ) x), '[]'::jsonb);
end $$;

-- 5. Small actions that carry no text ----------------------------------------------------------------------------------
-- p_on says what the farmer wants, so a repeated or retried tap never flips it back.
create or replace function public.community_react(p_post uuid, p_type text, p_on boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := public.community_require_farmer();
begin
  if p_type not in ('helpful', 'tried', 'thanks') then raise exception 'bad_reaction' using errcode = '22023'; end if;
  if p_on then
    insert into public.post_reactions (post_id, farmer_id, reaction_type)
    select p.id, v_me, p_type from public.social_posts p where p.id = p_post and p.is_published and p.status = 'published'
    on conflict do nothing;
  else
    delete from public.post_reactions where post_id = p_post and farmer_id = v_me and reaction_type = p_type;
  end if;
end $$;

create or replace function public.community_save(p_post uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := public.community_require_farmer();
begin
  if p_on then
    insert into public.post_saves (post_id, farmer_id)
    select p.id, v_me from public.social_posts p where p.id = p_post and p.is_published and p.status = 'published'
    on conflict do nothing;
  else
    delete from public.post_saves where post_id = p_post and farmer_id = v_me;
  end if;
end $$;

-- The farmer takes back his own post, comment or message. The row stays; it is only hidden.
create or replace function public.community_remove(p_what text, p_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := public.community_require_farmer(); v_n int := 0;
begin
  if p_what = 'post' then
    update public.social_posts set is_published = false, status = 'deleted', updated_at = now() where id = p_id and farmer_id = v_me;
  elsif p_what = 'comment' then
    update public.post_comments set is_hidden = true, updated_at = now() where id = p_id and farmer_id = v_me;
  elsif p_what = 'group_message' then
    update public.group_chat_messages set is_hidden = true, updated_at = now() where id = p_id and farmer_id = v_me;
  else
    raise exception 'bad_content_type' using errcode = '22023';
  end if;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

create or replace function public.community_report(p_what text, p_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := public.community_require_farmer();
begin
  if p_reason not in ('spam', 'misinformation', 'abuse', 'other') then raise exception 'bad_reason' using errcode = '22023'; end if;
  if p_what = 'post' then
    insert into public.post_reports (post_id, farmer_id, tenant_id, reason, status)
    select p.id, v_me, public.get_current_tenant_id(), p_reason, 'pending' from public.social_posts p where p.id = p_id
    on conflict (post_id, farmer_id) do nothing;
  elsif p_what in ('comment', 'group_message') then
    insert into public.content_reports (content_type, content_id, reported_by, report_reason, status)
    select p_what, p_id, v_me, p_reason, 'pending'
    where (case when p_what = 'comment' then exists (select 1 from public.post_comments c where c.id = p_id)
                else exists (select 1 from public.group_chat_messages m
                             where m.id = p_id and public.community_group_open_to(m.group_id, v_me)) end)
      and not exists (select 1 from public.content_reports r
                      where r.content_type = p_what and r.content_id = p_id and r.reported_by = v_me);
  else
    raise exception 'bad_content_type' using errcode = '22023';
  end if;
end $$;

create or replace function public.community_join(p_group uuid, p_on boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := public.community_require_farmer();
begin
  if p_on then
    insert into public.group_chat_members (group_id, farmer_id, role)
    select g.id, v_me, 'member' from public.group_chats g where g.id = p_group and g.is_active
    on conflict do nothing;
  else
    delete from public.group_chat_members where group_id = p_group and farmer_id = v_me;
  end if;
  update public.group_chats g
  set member_count = (select count(*)::int from public.group_chat_members m where m.group_id = p_group)
  where g.id = p_group;
end $$;

-- 6. Translation store: written by the edge function only, one translation per text and language for all farmers -------
create or replace function public.community_store_translation(p_what text, p_id uuid, p_lang text, p_text text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_add jsonb := jsonb_build_object(p_lang, p_text);
begin
  if p_what = 'post' then
    update public.social_posts set translations = coalesce(translations, '{}'::jsonb) || v_add where id = p_id;
  elsif p_what = 'comment' then
    update public.post_comments set translations = coalesce(translations, '{}'::jsonb) || v_add where id = p_id;
  elsif p_what = 'group_message' then
    update public.group_chat_messages set translations = coalesce(translations, '{}'::jsonb) || v_add where id = p_id;
  elsif p_what = 'group' then
    update public.group_chats set translations = coalesce(translations, '{}'::jsonb) || v_add where id = p_id;
  end if;
end $$;
revoke all on function public.community_store_translation(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.community_store_translation(text, uuid, text, text) to service_role;

-- The app's functions: callable by the app's role; each one checks the session itself.
do $$
declare f text;
begin
  foreach f in array array[
    'community_feed(text,text,text,text,text,timestamptz,uuid,int)', 'community_comments(uuid,text)', 'community_topics(int)',
    'community_groups(text)', 'community_group_messages(uuid,text,timestamptz,int)', 'community_react(uuid,text,boolean)',
    'community_save(uuid,boolean)', 'community_remove(text,uuid)', 'community_report(text,uuid,text)', 'community_join(uuid,boolean)']
  loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $$;

-- 7. Close the direct paths --------------------------------------------------------------------------------------------
-- Posts: no reading without a verified session, and no policy that trusts a header.
drop policy if exists "Anyone can view published posts" on public.social_posts;
drop policy if exists social_posts_select_published on public.social_posts;
drop policy if exists social_posts_insert_own on public.social_posts;
drop policy if exists social_posts_update_own on public.social_posts;
drop policy if exists social_posts_delete_own on public.social_posts;
drop policy if exists community_posts_read_signed_in on public.social_posts;
create policy community_posts_read_signed_in on public.social_posts for select
  using ((is_published and status = 'published' and (select public.get_current_farmer_id()) is not null)
         or (select public.is_super_admin()));

-- Group messages: a farmer-made group is read by its members only (any signed-in farmer could read every group).
drop policy if exists "Group members can view messages" on public.group_chat_messages;
create policy "Group members can view messages" on public.group_chat_messages for select
  using ((not is_hidden and public.community_can_read_group(group_id)) or (select public.is_super_admin()));

-- Text is written only after moderation, by the edge function.
revoke insert, update, delete, truncate on public.social_posts, public.post_comments, public.post_saves, public.post_likes,
  public.group_chats, public.group_chat_members, public.group_chat_messages from anon, authenticated;
revoke update, truncate on public.post_reactions, public.post_reports, public.content_reports from anon, authenticated;
revoke insert, update, delete, truncate on public.post_translations from anon, authenticated;

-- These two take any farmer's id as an argument. Kept, but for the server only.
revoke execute on function public.toggle_post_like(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.toggle_post_save(uuid, uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
