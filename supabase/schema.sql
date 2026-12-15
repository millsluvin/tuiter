-- ============================================================================
-- Pulso · Esquema completo para Supabase (PostgreSQL + RLS + Storage + Realtime)
-- Idempotente: sirve tanto para instalación nueva como para actualizar una BD existente.
-- Pega y ejecuta este archivo completo en el SQL Editor de Supabase.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Tablas principales (y columnas nuevas si la BD ya existía)
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  display_name text,
  avatar_url text,
  bio text not null default '' check (char_length(bio) <= 160),
  mood_emoji text not null default '' check (char_length(mood_emoji) <= 12),
  mood_text text not null default '' check (char_length(mood_text) <= 60),
  banner_color text not null default 'blue',
  avatar_is_custom boolean not null default false,
  pinned_post_id uuid,
  notify_followed_posts boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists mood_emoji text not null default '';
alter table public.profiles
  add column if not exists mood_text text not null default '';
alter table public.profiles
  add column if not exists banner_color text not null default 'blue';
alter table public.profiles
  add column if not exists avatar_is_custom boolean not null default false;
alter table public.profiles
  add column if not exists pinned_post_id uuid;
alter table public.profiles
  add column if not exists notify_followed_posts boolean not null default true;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_mood_emoji_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_mood_emoji_check check (char_length(mood_emoji) <= 12);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_mood_text_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_mood_text_check check (char_length(mood_text) <= 60);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_banner_color_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_banner_color_check check (char_length(banner_color) <= 24);
  end if;
end;
$$;

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '',
  image_url text,
  edited_at timestamptz,
  quoted_post_id uuid references public.posts(id) on delete set null,
  is_anonymous boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.posts
  add column if not exists edited_at timestamptz;
alter table public.posts
  add column if not exists quoted_post_id uuid references public.posts(id) on delete set null;
alter table public.posts
  add column if not exists is_anonymous boolean not null default false;

do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.posts'::regclass
      and contype = 'c'
      and (
        conname = 'posts_content_check'
        or conname = 'posts_content_valid_check'
        or pg_get_constraintdef(oid) ilike '%char_length(content)%'
      )
  loop
    execute format('alter table public.posts drop constraint if exists %I', c_name);
  end loop;

  alter table public.posts
    add constraint posts_content_valid_check check (
      char_length(content) <= 280
      and (
        char_length(trim(content)) > 0
        or image_url is not null
        or quoted_post_id is not null
      )
    );
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_pinned_post_id_fkey'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_pinned_post_id_fkey
      foreign key (pinned_post_id) references public.posts(id) on delete set null;
  end if;
end;
$$;

create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create table if not exists public.replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.replies(id) on delete cascade,
  content text not null check (
    char_length(trim(content)) > 0
    and char_length(content) <= 280
  ),
  created_at timestamptz not null default now()
);

alter table public.replies
  add column if not exists parent_id uuid references public.replies(id) on delete cascade;

create table if not exists public.retweets (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create table if not exists public.salseo_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

create table if not exists public.profile_wall_notes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (
    char_length(trim(content)) > 0
    and char_length(content) <= 160
  ),
  bg_color text not null default 'default',
  created_at timestamptz not null default now()
);

alter table public.profile_wall_notes
  add column if not exists bg_color text not null default 'default';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profile_wall_notes_bg_color_check'
      and conrelid = 'public.profile_wall_notes'::regclass
  ) then
    alter table public.profile_wall_notes
      add constraint profile_wall_notes_bg_color_check check (
        bg_color in ('default', 'yellow', 'pink', 'blue', 'green', 'purple', 'orange')
      );
  end if;
end;
$$;

create table if not exists public.profile_anonymous_questions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  question text not null check (
    char_length(trim(question)) > 0
    and char_length(question) <= 240
  ),
  answer text check (
    answer is null
    or (char_length(trim(answer)) > 0 and char_length(answer) <= 280)
  ),
  is_published boolean not null default false,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.profile_cards (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  favorite_song text not null default '' check (char_length(favorite_song) <= 120),
  favorite_food text not null default '' check (char_length(favorite_food) <= 120),
  favorite_media text not null default '' check (char_length(favorite_media) <= 120),
  fun_fact text not null default '' check (char_length(fun_fact) <= 200),
  likes_freeform text not null default '' check (char_length(likes_freeform) <= 400),
  images text[] not null default '{}' check (cardinality(images) <= 3),
  bg_color text not null default 'obsidian',
  updated_at timestamptz not null default now()
);

alter table public.profile_cards
  add column if not exists bg_color text not null default 'obsidian';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profile_cards_bg_color_check'
      and conrelid = 'public.profile_cards'::regclass
  ) then
    alter table public.profile_cards
      add constraint profile_cards_bg_color_check check (
        bg_color in (
          'obsidian',
          'midnight',
          'amethyst',
          'rosewood',
          'emerald',
          'amber',
          'crimson',
          'slate'
        )
      );
  end if;
end;
$$;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete cascade,
  type text not null,
  post_id uuid references public.posts(id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.notifications
  alter column actor_id drop not null;

do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.notifications'::regclass
      and contype = 'c'
      and (
        conname = 'notifications_type_check'
        or pg_get_constraintdef(oid) ilike '%type%'
      )
  loop
    execute format('alter table public.notifications drop constraint if exists %I', c_name);
  end loop;

  alter table public.notifications
    add constraint notifications_type_check check (
      type in ('like', 'reply', 'retweet', 'quote', 'follow', 'eyes', 'wall_note', 'mention', 'anon_question', 'new_post', 'group_invite')
    );
end;
$$;

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (
    char_length(trim(content)) > 0
    and char_length(content) <= 1000
  ),
  reply_to_id uuid references public.chat_messages(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '😂', '👀', '🔥', '👍')),
  created_at timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

create table if not exists public.chat_polls (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.chat_messages(id) on delete cascade,
  question text not null check (
    char_length(trim(question)) > 0
    and char_length(question) <= 180
  ),
  options jsonb not null check (
    jsonb_typeof(options) = 'array'
    and jsonb_array_length(options) between 2 and 4
  ),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.chat_polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  option_index integer not null check (option_index >= 0 and option_index <= 3),
  created_at timestamptz not null default now(),
  unique (poll_id, user_id)
);

-- Chats privados 1 a 1 (DMs)
create table if not exists public.dm_conversations (
  id uuid primary key default gen_random_uuid(),
  participant_a uuid not null references public.profiles(id) on delete cascade,
  participant_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (participant_a < participant_b),
  unique (participant_a, participant_b)
);

create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.dm_conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (
    char_length(trim(content)) > 0
    and char_length(content) <= 1000
  ),
  created_at timestamptz not null default now()
);

-- Tuiter Real (Momentos diarios estilo BeReal)
create table if not exists public.real_moments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  moment_date date not null,
  prompt_text text not null default 'Hora de compartir tu momento',
  back_image_url text not null,
  front_image_url text not null,
  caption text not null default '' check (char_length(caption) <= 140),
  location text not null default '' check (char_length(location) <= 60),
  is_late boolean not null default false,
  late_minutes integer not null default 0 check (late_minutes >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, moment_date)
);

create table if not exists public.real_moment_reactions (
  id uuid primary key default gen_random_uuid(),
  moment_id uuid not null references public.real_moments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null default '⚡' check (char_length(emoji) <= 12),
  realmoji_url text,
  created_at timestamptz not null default now(),
  unique (moment_id, user_id)
);

create table if not exists public.real_moment_comments (
  id uuid primary key default gen_random_uuid(),
  moment_id uuid not null references public.real_moments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (
    char_length(trim(content)) > 0
    and char_length(content) <= 200
  ),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (
    char_length(trim(name)) >= 2
    and char_length(name) <= 50
  ),
  description text not null default '' check (char_length(description) <= 160),
  emoji text not null default '💬' check (char_length(emoji) <= 16),
  color text not null default 'blue' check (
    color in ('blue', 'purple', 'emerald', 'rose', 'amber', 'cyan', 'crimson', 'slate')
  ),
  is_private boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

create table if not exists public.chat_group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (
    char_length(trim(content)) > 0
    and char_length(content) <= 1000
  ),
  reply_to_id uuid references public.chat_group_messages(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.chat_groups(id) on delete cascade,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  invitee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

alter table public.notifications
  add column if not exists group_id uuid references public.chat_groups(id) on delete cascade;

alter table public.notifications
  add column if not exists invite_id uuid references public.chat_group_invites(id) on delete cascade;

-- 2. Índices para rendimiento
-- ----------------------------------------------------------------------------

create index if not exists idx_posts_created_at on public.posts (created_at desc);
create index if not exists idx_posts_user_id on public.posts (user_id);
create index if not exists idx_posts_quoted_post_id on public.posts (quoted_post_id);
create index if not exists idx_likes_post_id on public.likes (post_id);
create index if not exists idx_likes_user_id on public.likes (user_id);
create index if not exists idx_replies_post_id_created_at on public.replies (post_id, created_at asc);
create index if not exists idx_replies_parent_id on public.replies (parent_id);
create index if not exists idx_retweets_post_id on public.retweets (post_id);
create index if not exists idx_retweets_user_id on public.retweets (user_id);
create index if not exists idx_follows_follower_id on public.follows (follower_id);
create index if not exists idx_follows_following_id on public.follows (following_id);
create index if not exists idx_bookmarks_user_id_created_at on public.bookmarks (user_id, created_at desc);
create index if not exists idx_salseo_post_id on public.salseo_reactions (post_id);
create index if not exists idx_salseo_user_id on public.salseo_reactions (user_id);
create index if not exists idx_wall_notes_profile_id_created_at on public.profile_wall_notes (profile_id, created_at desc);
create index if not exists idx_anon_questions_profile_created on public.profile_anonymous_questions (profile_id, created_at desc);
create index if not exists idx_notifications_user_id_created_at on public.notifications (user_id, created_at desc);
create unique index if not exists idx_notifications_unique_new_post
  on public.notifications (user_id, post_id, type)
  where type = 'new_post' and post_id is not null;
create index if not exists idx_chat_messages_created_at on public.chat_messages (created_at desc);
create index if not exists idx_chat_messages_reply_to_id on public.chat_messages (reply_to_id);
create index if not exists idx_chat_reactions_message_id on public.chat_message_reactions (message_id);
create index if not exists idx_chat_polls_message_id on public.chat_polls (message_id);
create index if not exists idx_chat_poll_votes_poll_id on public.chat_poll_votes (poll_id);
create index if not exists idx_dm_conversations_participant_a on public.dm_conversations (participant_a);
create index if not exists idx_dm_conversations_participant_b on public.dm_conversations (participant_b);
create index if not exists idx_dm_conversations_updated_at on public.dm_conversations (updated_at desc);
create index if not exists idx_dm_messages_conversation_created on public.dm_messages (conversation_id, created_at asc);
create index if not exists idx_real_moments_date_created on public.real_moments (moment_date desc, created_at desc);
create index if not exists idx_real_moments_user_date on public.real_moments (user_id, moment_date desc);
create index if not exists idx_real_moment_reactions_moment_id on public.real_moment_reactions (moment_id);
create index if not exists idx_real_moment_comments_moment_created on public.real_moment_comments (moment_id, created_at asc);
create index if not exists idx_chat_groups_updated_at on public.chat_groups (updated_at desc);
create index if not exists idx_chat_groups_is_private on public.chat_groups (is_private, updated_at desc);
create index if not exists idx_chat_group_members_group_id on public.chat_group_members (group_id);
create index if not exists idx_chat_group_members_user_id on public.chat_group_members (user_id);
create index if not exists idx_chat_group_messages_group_created on public.chat_group_messages (group_id, created_at desc);
create index if not exists idx_chat_group_messages_reply_to_id on public.chat_group_messages (reply_to_id);
create index if not exists idx_chat_group_invites_invitee_status on public.chat_group_invites (invitee_id, status, created_at desc);
create index if not exists idx_chat_group_invites_group_id on public.chat_group_invites (group_id);
create unique index if not exists idx_chat_group_invites_pending_unique
  on public.chat_group_invites (group_id, invitee_id)
  where status = 'pending';
create index if not exists idx_notifications_group_id on public.notifications (group_id);
create index if not exists idx_notifications_invite_id on public.notifications (invite_id);

-- 3. Sincronización automática de usuario de Discord -> public.profiles
-- ----------------------------------------------------------------------------

create or replace function public.handle_discord_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb;
  raw_username text;
  raw_display_name text;
  raw_avatar_url text;
begin
  meta := coalesce(new.raw_user_meta_data, '{}'::jsonb);

  raw_username := coalesce(
    nullif(trim(meta->'custom_claims'->>'username'), ''),
    nullif(trim(meta->>'preferred_username'), ''),
    nullif(trim(meta->>'user_name'), ''),
    nullif(trim(meta->>'name'), ''),
    nullif(trim(meta->>'full_name'), ''),
    'usuario_' || left(new.id::text, 6)
  );

  raw_display_name := coalesce(
    nullif(trim(meta->'custom_claims'->>'global_name'), ''),
    nullif(trim(meta->>'full_name'), ''),
    nullif(trim(meta->>'name'), ''),
    raw_username
  );

  raw_avatar_url := coalesce(
    nullif(trim(meta->>'avatar_url'), ''),
    nullif(trim(meta->>'picture'), '')
  );

  insert into public.profiles (id, username, display_name, avatar_url, updated_at)
  values (new.id, raw_username, raw_display_name, raw_avatar_url, now())
  on conflict (id) do update
    set username = excluded.username,
        display_name = excluded.display_name,
        avatar_url = case
          when public.profiles.avatar_is_custom then public.profiles.avatar_url
          else coalesce(excluded.avatar_url, public.profiles.avatar_url)
        end,
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_discord_user();

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
  after update of raw_user_meta_data on auth.users
  for each row
  execute function public.handle_discord_user();

-- 4. Seguridad Row Level Security (RLS)
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.replies enable row level security;
alter table public.retweets enable row level security;
alter table public.follows enable row level security;
alter table public.bookmarks enable row level security;
alter table public.salseo_reactions enable row level security;
alter table public.profile_wall_notes enable row level security;
alter table public.profile_anonymous_questions enable row level security;
alter table public.profile_cards enable row level security;
alter table public.notifications enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_message_reactions enable row level security;
alter table public.chat_polls enable row level security;
alter table public.chat_poll_votes enable row level security;
alter table public.dm_conversations enable row level security;
alter table public.dm_messages enable row level security;
alter table public.real_moments enable row level security;
alter table public.real_moment_reactions enable row level security;
alter table public.real_moment_comments enable row level security;
alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.chat_group_messages enable row level security;
alter table public.chat_group_invites enable row level security;

-- Funciones auxiliares SECURITY DEFINER para políticas RLS de grupos sin recursión
create or replace function public.is_chat_group_member(gid uuid, uid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_group_members
    where group_id = gid
      and user_id = uid
  );
$$;

create or replace function public.is_chat_group_public(gid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_groups
    where id = gid
      and is_private = false
  );
$$;

create or replace function public.has_pending_group_invite(gid uuid, uid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_group_invites
    where group_id = gid
      and invitee_id = uid
      and status = 'pending'
  );
$$;

create or replace function public.is_chat_group_owner(gid uuid, uid uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_groups
    where id = gid
      and created_by = uid
  ) or exists (
    select 1
    from public.chat_group_members
    where group_id = gid
      and user_id = uid
      and role = 'owner'
  );
$$;

-- Políticas de profiles
drop policy if exists "Perfiles visibles para todos" on public.profiles;
create policy "Perfiles visibles para todos"
  on public.profiles
  for select
  using (true);

drop policy if exists "Usuarios crean su propio perfil" on public.profiles;
create policy "Usuarios crean su propio perfil"
  on public.profiles
  for insert
  with check (auth.uid() = id);

drop policy if exists "Usuarios actualizan su propio perfil" on public.profiles;
create policy "Usuarios actualizan su propio perfil"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Políticas de posts
drop policy if exists "Posts visibles para todos" on public.posts;
create policy "Posts visibles para todos"
  on public.posts
  for select
  using (true);

drop policy if exists "Usuarios autenticados crean sus propios posts" on public.posts;
create policy "Usuarios autenticados crean sus propios posts"
  on public.posts
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios editan solo sus propios posts" on public.posts;
create policy "Usuarios editan solo sus propios posts"
  on public.posts
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios borran solo sus propios posts" on public.posts;
create policy "Usuarios borran solo sus propios posts"
  on public.posts
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de likes
drop policy if exists "Likes visibles para todos" on public.likes;
create policy "Likes visibles para todos"
  on public.likes
  for select
  using (true);

drop policy if exists "Usuarios autenticados dan like como ellos mismos" on public.likes;
create policy "Usuarios autenticados dan like como ellos mismos"
  on public.likes
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios quitan solo sus propios likes" on public.likes;
create policy "Usuarios quitan solo sus propios likes"
  on public.likes
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de replies
drop policy if exists "Respuestas visibles para todos" on public.replies;
create policy "Respuestas visibles para todos"
  on public.replies
  for select
  using (true);

drop policy if exists "Usuarios autenticados crean sus propias respuestas" on public.replies;
create policy "Usuarios autenticados crean sus propias respuestas"
  on public.replies
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios borran solo sus propias respuestas" on public.replies;
create policy "Usuarios borran solo sus propias respuestas"
  on public.replies
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de retweets
drop policy if exists "Retuits visibles para todos" on public.retweets;
create policy "Retuits visibles para todos"
  on public.retweets
  for select
  using (true);

drop policy if exists "Usuarios autenticados retuitean como ellos mismos" on public.retweets;
create policy "Usuarios autenticados retuitean como ellos mismos"
  on public.retweets
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios quitan solo sus propios retuits" on public.retweets;
create policy "Usuarios quitan solo sus propios retuits"
  on public.retweets
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de follows
drop policy if exists "Seguidores visibles para todos" on public.follows;
create policy "Seguidores visibles para todos"
  on public.follows
  for select
  using (true);

drop policy if exists "Usuarios siguen como ellos mismos" on public.follows;
create policy "Usuarios siguen como ellos mismos"
  on public.follows
  for insert
  to authenticated
  with check (auth.uid() = follower_id);

drop policy if exists "Usuarios dejan de seguir solo por sí mismos" on public.follows;
create policy "Usuarios dejan de seguir solo por sí mismos"
  on public.follows
  for delete
  to authenticated
  using (auth.uid() = follower_id);

-- Políticas de bookmarks (ESTRICTAMENTE PRIVADAS)
drop policy if exists "Bookmarks privados para su dueño" on public.bookmarks;
create policy "Bookmarks privados para su dueño"
  on public.bookmarks
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Usuarios guardan sus propios bookmarks" on public.bookmarks;
create policy "Usuarios guardan sus propios bookmarks"
  on public.bookmarks
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios borran sus propios bookmarks" on public.bookmarks;
create policy "Usuarios borran sus propios bookmarks"
  on public.bookmarks
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de salseo_reactions
drop policy if exists "Reacciones de salseo visibles para todos" on public.salseo_reactions;
create policy "Reacciones de salseo visibles para todos"
  on public.salseo_reactions
  for select
  using (true);

drop policy if exists "Usuarios marcan salseo como ellos mismos" on public.salseo_reactions;
create policy "Usuarios marcan salseo como ellos mismos"
  on public.salseo_reactions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios quitan su marca de salseo" on public.salseo_reactions;
create policy "Usuarios quitan su marca de salseo"
  on public.salseo_reactions
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de profile_wall_notes
drop policy if exists "Notas del muro visibles para todos" on public.profile_wall_notes;
create policy "Notas del muro visibles para todos"
  on public.profile_wall_notes
  for select
  using (true);

drop policy if exists "Usuarios autenticados firman muros" on public.profile_wall_notes;
create policy "Usuarios autenticados firman muros"
  on public.profile_wall_notes
  for insert
  to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "Autor o dueño del perfil borra notas del muro" on public.profile_wall_notes;
create policy "Autor o dueño del perfil borra notas del muro"
  on public.profile_wall_notes
  for delete
  to authenticated
  using (auth.uid() = author_id or auth.uid() = profile_id);

-- Políticas de profile_anonymous_questions
drop policy if exists "Preguntas anónimas publicadas o del dueño" on public.profile_anonymous_questions;
create policy "Preguntas anónimas publicadas o del dueño"
  on public.profile_anonymous_questions
  for select
  using (is_published = true or auth.uid() = profile_id);

drop policy if exists "Usuarios autenticados envían preguntas anónimas" on public.profile_anonymous_questions;
create policy "Usuarios autenticados envían preguntas anónimas"
  on public.profile_anonymous_questions
  for insert
  to authenticated
  with check (sender_id is null or auth.uid() = sender_id);

drop policy if exists "Dueño del perfil responde o publica preguntas" on public.profile_anonymous_questions;
create policy "Dueño del perfil responde o publica preguntas"
  on public.profile_anonymous_questions
  for update
  to authenticated
  using (auth.uid() = profile_id)
  with check (auth.uid() = profile_id);

drop policy if exists "Dueño del perfil borra preguntas anónimas" on public.profile_anonymous_questions;
create policy "Dueño del perfil borra preguntas anónimas"
  on public.profile_anonymous_questions
  for delete
  to authenticated
  using (auth.uid() = profile_id);

grant select on public.profile_anonymous_questions to anon;
grant select, insert, update, delete on public.profile_anonymous_questions to authenticated;
grant select on public.profile_wall_notes to anon;
grant select, insert, update, delete on public.profile_wall_notes to authenticated;

-- Políticas de profile_cards
drop policy if exists "Tarjetas de perfil visibles para todos" on public.profile_cards;
create policy "Tarjetas de perfil visibles para todos"
  on public.profile_cards
  for select
  using (true);

drop policy if exists "Usuarios crean su propia tarjeta de perfil" on public.profile_cards;
create policy "Usuarios crean su propia tarjeta de perfil"
  on public.profile_cards
  for insert
  to authenticated
  with check (auth.uid() = profile_id);

drop policy if exists "Usuarios actualizan su propia tarjeta de perfil" on public.profile_cards;
create policy "Usuarios actualizan su propia tarjeta de perfil"
  on public.profile_cards
  for update
  to authenticated
  using (auth.uid() = profile_id)
  with check (auth.uid() = profile_id);

drop policy if exists "Usuarios borran su propia tarjeta de perfil" on public.profile_cards;
create policy "Usuarios borran su propia tarjeta de perfil"
  on public.profile_cards
  for delete
  to authenticated
  using (auth.uid() = profile_id);

grant select on public.profile_cards to anon;
grant select, insert, update, delete on public.profile_cards to authenticated;

-- Políticas de chat_messages (aislado de posts y perfiles)
grant usage on schema public to anon, authenticated;
grant select on table public.chat_messages to anon;
grant select, insert, delete on table public.chat_messages to authenticated;
grant all on table public.chat_messages to service_role;

drop policy if exists "Mensajes de chat visibles para todos" on public.chat_messages;
create policy "Mensajes de chat visibles para todos"
  on public.chat_messages
  for select
  using (true);

drop policy if exists "Usuarios autenticados envían mensajes al chat" on public.chat_messages;
create policy "Usuarios autenticados envían mensajes al chat"
  on public.chat_messages
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Autores borran sus propios mensajes de chat" on public.chat_messages;
create policy "Autores borran sus propios mensajes de chat"
  on public.chat_messages
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de chat_message_reactions
grant select on table public.chat_message_reactions to anon;
grant select, insert, delete on table public.chat_message_reactions to authenticated;
grant all on table public.chat_message_reactions to service_role;

drop policy if exists "Reacciones del chat visibles para todos" on public.chat_message_reactions;
create policy "Reacciones del chat visibles para todos"
  on public.chat_message_reactions
  for select
  using (true);

drop policy if exists "Usuarios autenticados reaccionan en el chat" on public.chat_message_reactions;
create policy "Usuarios autenticados reaccionan en el chat"
  on public.chat_message_reactions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios quitan sus propias reacciones del chat" on public.chat_message_reactions;
create policy "Usuarios quitan sus propias reacciones del chat"
  on public.chat_message_reactions
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de chat_polls
grant select on table public.chat_polls to anon;
grant select, insert, delete on table public.chat_polls to authenticated;
grant all on table public.chat_polls to service_role;

drop policy if exists "Encuestas del chat visibles para todos" on public.chat_polls;
create policy "Encuestas del chat visibles para todos"
  on public.chat_polls
  for select
  using (true);

drop policy if exists "Usuarios autenticados crean encuestas en sus mensajes" on public.chat_polls;
create policy "Usuarios autenticados crean encuestas en sus mensajes"
  on public.chat_polls
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.chat_messages
      where id = message_id
        and user_id = auth.uid()
    )
  );

drop policy if exists "Autores borran sus encuestas del chat" on public.chat_polls;
create policy "Autores borran sus encuestas del chat"
  on public.chat_polls
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.chat_messages
      where id = message_id
        and user_id = auth.uid()
    )
  );

-- Políticas de chat_poll_votes
grant select on table public.chat_poll_votes to anon;
grant select, insert, update, delete on table public.chat_poll_votes to authenticated;
grant all on table public.chat_poll_votes to service_role;

drop policy if exists "Votos de encuestas del chat visibles para todos" on public.chat_poll_votes;
create policy "Votos de encuestas del chat visibles para todos"
  on public.chat_poll_votes
  for select
  using (true);

drop policy if exists "Usuarios autenticados votan en encuestas" on public.chat_poll_votes;
create policy "Usuarios autenticados votan en encuestas"
  on public.chat_poll_votes
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios cambian su voto en encuestas" on public.chat_poll_votes;
create policy "Usuarios cambian su voto en encuestas"
  on public.chat_poll_votes
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios quitan su voto en encuestas" on public.chat_poll_votes;
create policy "Usuarios quitan su voto en encuestas"
  on public.chat_poll_votes
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de notifications (PRIVADAS)
drop policy if exists "Usuarios ven solo sus notificaciones" on public.notifications;
create policy "Usuarios ven solo sus notificaciones"
  on public.notifications
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Usuarios actualizan solo sus notificaciones" on public.notifications;
create policy "Usuarios actualizan solo sus notificaciones"
  on public.notifications
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios borran solo sus notificaciones" on public.notifications;
create policy "Usuarios borran solo sus notificaciones"
  on public.notifications
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de DMs (PRIVADAS: solo participant_a y participant_b)
grant select, insert, update on table public.dm_conversations to authenticated;
grant all on table public.dm_conversations to service_role;

drop policy if exists "Participantes ven sus conversaciones privadas" on public.dm_conversations;
create policy "Participantes ven sus conversaciones privadas"
  on public.dm_conversations
  for select
  to authenticated
  using (auth.uid() = participant_a or auth.uid() = participant_b);

drop policy if exists "Participantes crean conversaciones privadas" on public.dm_conversations;
create policy "Participantes crean conversaciones privadas"
  on public.dm_conversations
  for insert
  to authenticated
  with check (
    participant_a < participant_b
    and (auth.uid() = participant_a or auth.uid() = participant_b)
  );

drop policy if exists "Participantes actualizan su conversación privada" on public.dm_conversations;
create policy "Participantes actualizan su conversación privada"
  on public.dm_conversations
  for update
  to authenticated
  using (auth.uid() = participant_a or auth.uid() = participant_b)
  with check (auth.uid() = participant_a or auth.uid() = participant_b);

grant select, insert, delete on table public.dm_messages to authenticated;
grant all on table public.dm_messages to service_role;

drop policy if exists "Participantes leen mensajes de su conversación" on public.dm_messages;
create policy "Participantes leen mensajes de su conversación"
  on public.dm_messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.dm_conversations c
      where c.id = conversation_id
        and (auth.uid() = c.participant_a or auth.uid() = c.participant_b)
    )
  );

drop policy if exists "Participantes envían mensajes a su conversación" on public.dm_messages;
create policy "Participantes envían mensajes a su conversación"
  on public.dm_messages
  for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1
      from public.dm_conversations c
      where c.id = conversation_id
        and (auth.uid() = c.participant_a or auth.uid() = c.participant_b)
    )
  );

drop policy if exists "Autores borran sus propios mensajes directos" on public.dm_messages;
create policy "Autores borran sus propios mensajes directos"
  on public.dm_messages
  for delete
  to authenticated
  using (auth.uid() = sender_id);

-- Trigger para actualizar updated_at de la conversación al recibir un DM
create or replace function public.touch_dm_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.dm_conversations
    set updated_at = new.created_at
    where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists trg_dm_messages_touch_conversation on public.dm_messages;
create trigger trg_dm_messages_touch_conversation
  after insert on public.dm_messages
  for each row
  execute function public.touch_dm_conversation_on_message();

-- Políticas de Grupos de Chat (chat_groups, chat_group_members, chat_group_messages, chat_group_invites)
grant select on table public.chat_groups to anon;
grant select, insert, update, delete on table public.chat_groups to authenticated;
grant all on table public.chat_groups to service_role;

drop policy if exists "Grupos visibles según privacidad, membresía o invitación" on public.chat_groups;
create policy "Grupos visibles según privacidad, membresía o invitación"
  on public.chat_groups
  for select
  using (
    not is_private
    or created_by = auth.uid()
    or public.is_chat_group_member(id, auth.uid())
    or public.has_pending_group_invite(id, auth.uid())
  );

drop policy if exists "Usuarios autenticados crean grupos" on public.chat_groups;
create policy "Usuarios autenticados crean grupos"
  on public.chat_groups
  for insert
  to authenticated
  with check (auth.uid() = created_by);

drop policy if exists "Propietarios editan su grupo" on public.chat_groups;
create policy "Propietarios editan su grupo"
  on public.chat_groups
  for update
  to authenticated
  using (auth.uid() = created_by or public.is_chat_group_owner(id, auth.uid()))
  with check (auth.uid() = created_by or public.is_chat_group_owner(id, auth.uid()));

drop policy if exists "Creadores borran su grupo" on public.chat_groups;
create policy "Creadores borran su grupo"
  on public.chat_groups
  for delete
  to authenticated
  using (auth.uid() = created_by);

grant select, insert, delete on table public.chat_group_members to authenticated;
grant all on table public.chat_group_members to service_role;

drop policy if exists "Miembros visibles en grupos accesibles" on public.chat_group_members;
create policy "Miembros visibles en grupos accesibles"
  on public.chat_group_members
  for select
  to authenticated
  using (
    public.is_chat_group_public(group_id)
    or public.is_chat_group_member(group_id, auth.uid())
    or public.has_pending_group_invite(group_id, auth.uid())
  );

drop policy if exists "Unirse a grupo público o aceptar invitación" on public.chat_group_members;
create policy "Unirse a grupo público o aceptar invitación"
  on public.chat_group_members
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (
      public.is_chat_group_public(group_id)
      or public.has_pending_group_invite(group_id, auth.uid())
      or public.is_chat_group_owner(group_id, auth.uid())
    )
  );

drop policy if exists "Salir o expulsar de un grupo" on public.chat_group_members;
create policy "Salir o expulsar de un grupo"
  on public.chat_group_members
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_chat_group_owner(group_id, auth.uid())
  );

grant select, insert, delete on table public.chat_group_messages to authenticated;
grant all on table public.chat_group_messages to service_role;

drop policy if exists "Mensajes visibles en grupos públicos o para miembros" on public.chat_group_messages;
create policy "Mensajes visibles en grupos públicos o para miembros"
  on public.chat_group_messages
  for select
  to authenticated
  using (
    public.is_chat_group_public(group_id)
    or public.is_chat_group_member(group_id, auth.uid())
  );

drop policy if exists "Solo miembros envían mensajes al grupo" on public.chat_group_messages;
create policy "Solo miembros envían mensajes al grupo"
  on public.chat_group_messages
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_chat_group_member(group_id, auth.uid())
  );

drop policy if exists "Autores o propietarios borran mensajes de grupo" on public.chat_group_messages;
create policy "Autores o propietarios borran mensajes de grupo"
  on public.chat_group_messages
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_chat_group_owner(group_id, auth.uid())
  );

grant select, insert, update, delete on table public.chat_group_invites to authenticated;
grant all on table public.chat_group_invites to service_role;

drop policy if exists "Ver invitaciones propias o del grupo" on public.chat_group_invites;
create policy "Ver invitaciones propias o del grupo"
  on public.chat_group_invites
  for select
  to authenticated
  using (
    auth.uid() = invitee_id
    or auth.uid() = inviter_id
    or public.is_chat_group_member(group_id, auth.uid())
  );

drop policy if exists "Miembros invitan a otros usuarios al grupo" on public.chat_group_invites;
create policy "Miembros invitan a otros usuarios al grupo"
  on public.chat_group_invites
  for insert
  to authenticated
  with check (
    auth.uid() = inviter_id
    and inviter_id <> invitee_id
    and (
      public.is_chat_group_member(group_id, auth.uid())
      or public.is_chat_group_owner(group_id, auth.uid())
    )
  );

drop policy if exists "Invitado responde a su invitación" on public.chat_group_invites;
create policy "Invitado responde a su invitación"
  on public.chat_group_invites
  for update
  to authenticated
  using (auth.uid() = invitee_id)
  with check (auth.uid() = invitee_id);

drop policy if exists "Cancelar o borrar invitaciones de grupo" on public.chat_group_invites;
create policy "Cancelar o borrar invitaciones de grupo"
  on public.chat_group_invites
  for delete
  to authenticated
  using (
    auth.uid() = inviter_id
    or auth.uid() = invitee_id
    or public.is_chat_group_owner(group_id, auth.uid())
  );

-- Triggers automáticos para grupos de chat e invitaciones
create or replace function public.add_creator_as_chat_group_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.chat_group_members (group_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (group_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_chat_group_add_creator on public.chat_groups;
create trigger trg_chat_group_add_creator
  after insert on public.chat_groups
  for each row
  execute function public.add_creator_as_chat_group_owner();

create or replace function public.touch_chat_group_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.chat_groups
    set updated_at = new.created_at
    where id = new.group_id;
  return new;
end;
$$;

drop trigger if exists trg_chat_group_messages_touch on public.chat_group_messages;
create trigger trg_chat_group_messages_touch
  after insert on public.chat_group_messages
  for each row
  execute function public.touch_chat_group_on_message();

create or replace function public.notify_on_group_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.invitee_id <> new.inviter_id then
    insert into public.notifications (user_id, actor_id, type, post_id, group_id, invite_id)
    values (new.invitee_id, new.inviter_id, 'group_invite', null, new.group_id, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_on_group_invite on public.chat_group_invites;
create trigger trg_notify_on_group_invite
  after insert on public.chat_group_invites
  for each row
  execute function public.notify_on_group_invite();

-- Políticas de Tuiter Real (real_moments, real_moment_reactions, real_moment_comments)
grant select on table public.real_moments to anon;
grant select, insert, update, delete on table public.real_moments to authenticated;
grant all on table public.real_moments to service_role;

drop policy if exists "Momentos reales visibles para la comunidad" on public.real_moments;
create policy "Momentos reales visibles para la comunidad"
  on public.real_moments
  for select
  using (true);

drop policy if exists "Usuarios publican su propio momento real" on public.real_moments;
create policy "Usuarios publican su propio momento real"
  on public.real_moments
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios actualizan su propio momento real" on public.real_moments;
create policy "Usuarios actualizan su propio momento real"
  on public.real_moments
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios borran su propio momento real" on public.real_moments;
create policy "Usuarios borran su propio momento real"
  on public.real_moments
  for delete
  to authenticated
  using (auth.uid() = user_id);

grant select on table public.real_moment_reactions to anon;
grant select, insert, update, delete on table public.real_moment_reactions to authenticated;
grant all on table public.real_moment_reactions to service_role;

drop policy if exists "Reacciones RealMoji visibles para todos" on public.real_moment_reactions;
create policy "Reacciones RealMoji visibles para todos"
  on public.real_moment_reactions
  for select
  using (true);

drop policy if exists "Usuarios autenticados envían RealMoji" on public.real_moment_reactions;
create policy "Usuarios autenticados envían RealMoji"
  on public.real_moment_reactions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios actualizan su propio RealMoji" on public.real_moment_reactions;
create policy "Usuarios actualizan su propio RealMoji"
  on public.real_moment_reactions
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios borran su propio RealMoji" on public.real_moment_reactions;
create policy "Usuarios borran su propio RealMoji"
  on public.real_moment_reactions
  for delete
  to authenticated
  using (auth.uid() = user_id);

grant select on table public.real_moment_comments to anon;
grant select, insert, delete on table public.real_moment_comments to authenticated;
grant all on table public.real_moment_comments to service_role;

drop policy if exists "Comentarios de momentos reales visibles para todos" on public.real_moment_comments;
create policy "Comentarios de momentos reales visibles para todos"
  on public.real_moment_comments
  for select
  using (true);

drop policy if exists "Usuarios autenticados comentan momentos reales" on public.real_moment_comments;
create policy "Usuarios autenticados comentan momentos reales"
  on public.real_moment_comments
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Autores borran sus propios comentarios de momentos" on public.real_moment_comments;
create policy "Autores borran sus propios comentarios de momentos"
  on public.real_moment_comments
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 5. Triggers automáticos para notificaciones
-- ----------------------------------------------------------------------------

create or replace function public.notify_on_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_user_id uuid;
begin
  select user_id into target_user_id from public.posts where id = new.post_id;
  if target_user_id is not null and target_user_id <> new.user_id then
    insert into public.notifications (user_id, actor_id, type, post_id)
    values (target_user_id, new.user_id, 'like', new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_on_like on public.likes;
create trigger trg_notify_on_like
  after insert on public.likes
  for each row
  execute function public.notify_on_like();

create or replace function public.notify_on_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_user_id uuid;
begin
  select user_id into target_user_id from public.posts where id = new.post_id;
  if target_user_id is not null and target_user_id <> new.user_id then
    insert into public.notifications (user_id, actor_id, type, post_id)
    values (target_user_id, new.user_id, 'reply', new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_on_reply on public.replies;
create trigger trg_notify_on_reply
  after insert on public.replies
  for each row
  execute function public.notify_on_reply();

create or replace function public.notify_on_retweet()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_user_id uuid;
begin
  select user_id into target_user_id from public.posts where id = new.post_id;
  if target_user_id is not null and target_user_id <> new.user_id then
    insert into public.notifications (user_id, actor_id, type, post_id)
    values (target_user_id, new.user_id, 'retweet', new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_on_retweet on public.retweets;
create trigger trg_notify_on_retweet
  after insert on public.retweets
  for each row
  execute function public.notify_on_retweet();

create or replace function public.notify_on_salseo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_user_id uuid;
begin
  select user_id into target_user_id from public.posts where id = new.post_id;
  if target_user_id is not null and target_user_id <> new.user_id then
    insert into public.notifications (user_id, actor_id, type, post_id)
    values (target_user_id, new.user_id, 'eyes', new.post_id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_on_salseo on public.salseo_reactions;
create trigger trg_notify_on_salseo
  after insert on public.salseo_reactions
  for each row
  execute function public.notify_on_salseo();

create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.following_id <> new.follower_id then
    insert into public.notifications (user_id, actor_id, type, post_id)
    values (new.following_id, new.follower_id, 'follow', null);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_on_follow on public.follows;
create trigger trg_notify_on_follow
  after insert on public.follows
  for each row
  execute function public.notify_on_follow();

create or replace function public.notify_on_quote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  quoted_owner_id uuid;
begin
  -- Nunca revelar al autor si la cita es una confesión anónima
  if new.quoted_post_id is not null and new.is_anonymous = false then
    select user_id into quoted_owner_id from public.posts where id = new.quoted_post_id;
    if quoted_owner_id is not null and quoted_owner_id <> new.user_id then
      insert into public.notifications (user_id, actor_id, type, post_id)
      values (quoted_owner_id, new.user_id, 'quote', new.id);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_on_quote on public.posts;
create trigger trg_notify_on_quote
  after insert on public.posts
  for each row
  execute function public.notify_on_quote();

create or replace function public.notify_on_wall_note()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.profile_id <> new.author_id then
    insert into public.notifications (user_id, actor_id, type, post_id)
    values (new.profile_id, new.author_id, 'wall_note', null);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_on_wall_note on public.profile_wall_notes;
create trigger trg_notify_on_wall_note
  after insert on public.profile_wall_notes
  for each row
  execute function public.notify_on_wall_note();

create or replace function public.notify_on_anon_question()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.sender_id is null or new.profile_id <> new.sender_id then
    begin
      insert into public.notifications (user_id, actor_id, type, post_id)
      values (new.profile_id, null, 'anon_question', null);
    exception
      when others then
        null;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notify_on_anon_question on public.profile_anonymous_questions;
create trigger trg_notify_on_anon_question
  after insert on public.profile_anonymous_questions
  for each row
  execute function public.notify_on_anon_question();

create or replace function public.notify_mentions_on_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  mentioned_handle text;
  mentioned_user_id uuid;
  effective_actor_id uuid;
begin
  if new.content is null or position('@' in new.content) = 0 then
    return new;
  end if;

  effective_actor_id := case when new.is_anonymous then null else new.user_id end;

  for mentioned_handle in
    select distinct lower(m[1])
    from regexp_matches(new.content, '@([A-Za-z0-9._-]+)', 'g') as m
  loop
    for mentioned_user_id in
      select id
      from public.profiles
      where lower(username) = mentioned_handle
        and id <> new.user_id
    loop
      insert into public.notifications (user_id, actor_id, type, post_id)
      values (mentioned_user_id, effective_actor_id, 'mention', new.id);
    end loop;
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_notify_mentions_on_post on public.posts;
create trigger trg_notify_mentions_on_post
  after insert on public.posts
  for each row
  execute function public.notify_mentions_on_post();

create or replace function public.notify_mentions_on_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  mentioned_handle text;
  mentioned_user_id uuid;
begin
  if new.content is null or position('@' in new.content) = 0 then
    return new;
  end if;

  for mentioned_handle in
    select distinct lower(m[1])
    from regexp_matches(new.content, '@([A-Za-z0-9._-]+)', 'g') as m
  loop
    for mentioned_user_id in
      select id
      from public.profiles
      where lower(username) = mentioned_handle
        and id <> new.user_id
    loop
      insert into public.notifications (user_id, actor_id, type, post_id)
      values (mentioned_user_id, new.user_id, 'mention', new.post_id);
    end loop;
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_notify_mentions_on_reply on public.replies;
create trigger trg_notify_mentions_on_reply
  after insert on public.replies
  for each row
  execute function public.notify_mentions_on_reply();

create or replace function public.notify_followers_on_post()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Nunca revelar al autor si el post es una confesión anónima
  if new.is_anonymous = true then
    return new;
  end if;

  begin
    insert into public.notifications (user_id, actor_id, type, post_id)
    select f.follower_id, new.user_id, 'new_post', new.id
    from public.follows f
    join public.profiles p on p.id = f.follower_id
    where f.following_id = new.user_id
      and f.follower_id <> new.user_id
      and coalesce(p.notify_followed_posts, true) = true
    on conflict do nothing;
  exception
    when others then
      null;
  end;

  return new;
end;
$$;

drop trigger if exists trg_notify_followers_on_post on public.posts;
create trigger trg_notify_followers_on_post
  after insert on public.posts
  for each row
  execute function public.notify_followers_on_post();

-- 6. Storage para imágenes de posts (bucket público "post-images")
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-images',
  'post-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Imágenes de posts públicas" on storage.objects;
create policy "Imágenes de posts públicas"
  on storage.objects
  for select
  using (bucket_id = 'post-images');

drop policy if exists "Usuarios suben imágenes a su carpeta" on storage.objects;
create policy "Usuarios suben imágenes a su carpeta"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Usuarios borran sus propias imágenes" on storage.objects;
create policy "Usuarios borran sus propias imágenes"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Storage para Tuiter Real (bucket público "real-moments")
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'real-moments',
  'real-moments',
  true,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Fotos de Tuiter Real públicas" on storage.objects;
create policy "Fotos de Tuiter Real públicas"
  on storage.objects
  for select
  using (bucket_id = 'real-moments');

drop policy if exists "Usuarios suben sus fotos a real-moments" on storage.objects;
create policy "Usuarios suben sus fotos a real-moments"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'real-moments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Usuarios actualizan sus fotos en real-moments" on storage.objects;
create policy "Usuarios actualizan sus fotos en real-moments"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'real-moments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Usuarios borran sus fotos de real-moments" on storage.objects;
create policy "Usuarios borran sus fotos de real-moments"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'real-moments'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Suscripciones Web Push (PWA móvil y escritorio)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user_id
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

grant select, insert, update, delete on table public.push_subscriptions to authenticated;
grant all on table public.push_subscriptions to service_role;

drop policy if exists "Usuarios ven solo sus suscripciones push" on public.push_subscriptions;
create policy "Usuarios ven solo sus suscripciones push"
  on public.push_subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Usuarios guardan sus suscripciones push" on public.push_subscriptions;
create policy "Usuarios guardan sus suscripciones push"
  on public.push_subscriptions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios actualizan sus suscripciones push" on public.push_subscriptions;
create policy "Usuarios actualizan sus suscripciones push"
  on public.push_subscriptions
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Usuarios borran sus suscripciones push" on public.push_subscriptions;
create policy "Usuarios borran sus suscripciones push"
  on public.push_subscriptions
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 7. Supabase Realtime (eventos INSERT, UPDATE y DELETE con payload completo)
-- ----------------------------------------------------------------------------

alter table public.posts replica identity full;
alter table public.likes replica identity full;
alter table public.replies replica identity full;
alter table public.retweets replica identity full;
alter table public.salseo_reactions replica identity full;
alter table public.follows replica identity full;
alter table public.notifications replica identity full;
alter table public.profile_wall_notes replica identity full;
alter table public.profile_anonymous_questions replica identity full;
alter table public.profile_cards replica identity full;
alter table public.chat_messages replica identity full;
alter table public.chat_message_reactions replica identity full;
alter table public.chat_polls replica identity full;
alter table public.chat_poll_votes replica identity full;
alter table public.dm_conversations replica identity full;
alter table public.dm_messages replica identity full;
alter table public.real_moments replica identity full;
alter table public.real_moment_reactions replica identity full;
alter table public.real_moment_comments replica identity full;
alter table public.chat_groups replica identity full;
alter table public.chat_group_members replica identity full;
alter table public.chat_group_messages replica identity full;
alter table public.chat_group_invites replica identity full;

do $$
declare
  tbl text;
  realtime_tables text[] := array[
    'posts',
    'likes',
    'replies',
    'retweets',
    'salseo_reactions',
    'follows',
    'notifications',
    'profile_wall_notes',
    'profile_anonymous_questions',
    'profile_cards',
    'chat_messages',
    'chat_message_reactions',
    'chat_polls',
    'chat_poll_votes',
    'dm_conversations',
    'dm_messages',
    'real_moments',
    'real_moment_reactions',
    'real_moment_comments',
    'chat_groups',
    'chat_group_members',
    'chat_group_messages',
    'chat_group_invites'
  ];
begin
  foreach tbl in array realtime_tables
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';
