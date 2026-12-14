"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Check,
  Loader2,
  Lock,
  NotebookPen,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  addLikeToPost,
  addRetweetToPost,
  addSalseoToPost,
  fetchHydratedPostById,
  removeLikeFromPost,
  removeRetweetFromPost,
  removeSalseoFromPost,
} from "@/lib/post-actions";
import { usePostInteractions } from "@/lib/use-post-interactions";
import {
  MAX_BIO_LENGTH,
  MAX_MOOD_TEXT_LENGTH,
  MAX_WALL_NOTE_LENGTH,
  MOOD_PRESETS,
  formatJoinMonth,
  formatRelativeTime,
  getProfileDisplayName,
} from "@/lib/utils";
import {
  WALL_NOTE_SELECT_FIELDS,
  normalizeWallNoteRow,
  type LikeRecord,
  type PostWithMeta,
  type Profile,
  type RawWallNoteRow,
  type RetweetRecord,
  type SalseoRecord,
  type WallNoteWithAuthor,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import { FollowButton } from "@/components/FollowButton";
import { PostCard } from "@/components/PostCard";
import { QuotePostModal } from "@/components/QuotePostModal";

type ProfileTab = "posts" | "retweets" | "wall" | "bookmarks";

interface ProfileClientProps {
  profile: Profile;
  initialPosts: PostWithMeta[];
  initialRetweetedPosts: PostWithMeta[];
  initialBookmarkedPosts: PostWithMeta[];
  initialWallNotes: WallNoteWithAuthor[];
  followerProfiles: Profile[];
  followingProfiles: Profile[];
  isFollowingInitial: boolean;
  currentProfile: Profile | null;
}

export function ProfileClient({
  profile: initialProfile,
  initialPosts,
  initialRetweetedPosts,
  initialBookmarkedPosts,
  initialWallNotes,
  followerProfiles,
  followingProfiles,
  isFollowingInitial,
  currentProfile,
}: ProfileClientProps) {
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [posts, setPosts] = useState<PostWithMeta[]>(initialPosts);
  const [retweetedPosts, setRetweetedPosts] = useState<PostWithMeta[]>(
    initialRetweetedPosts
  );
  const [bookmarkedPosts, setBookmarkedPosts] = useState<PostWithMeta[]>(
    initialBookmarkedPosts
  );
  const [wallNotes, setWallNotes] =
    useState<WallNoteWithAuthor[]>(initialWallNotes);

  const [activeTab, setActiveTab] = useState<ProfileTab>("posts");
  const [editingProfile, setEditingProfile] = useState(false);
  const [bioDraft, setBioDraft] = useState(initialProfile.bio ?? "");
  const [moodEmojiDraft, setMoodEmojiDraft] = useState(
    initialProfile.mood_emoji ?? ""
  );
  const [moodTextDraft, setMoodTextDraft] = useState(
    initialProfile.mood_text ?? ""
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [followersCount, setFollowersCount] = useState(followerProfiles.length);
  const [followModal, setFollowModal] = useState<
    "followers" | "following" | null
  >(null);

  const [wallNoteText, setWallNoteText] = useState("");
  const [submittingWallNote, setSubmittingWallNote] = useState(false);

  const [quotingPost, setQuotingPost] = useState<PostWithMeta | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const currentUserId = currentProfile?.id ?? null;
  const isOwnProfile = currentUserId === profile.id;
  const displayName = getProfileDisplayName(profile);

  const totalLikesReceived = posts.reduce(
    (sum, post) => sum + post.likes.length,
    0
  );

  useEffect(() => {
    setProfile(initialProfile);
    setBioDraft(initialProfile.bio ?? "");
    setMoodEmojiDraft(initialProfile.mood_emoji ?? "");
    setMoodTextDraft(initialProfile.mood_text ?? "");
    setPosts(initialPosts);
    setRetweetedPosts(initialRetweetedPosts);
    setBookmarkedPosts(initialBookmarkedPosts);
    setWallNotes(initialWallNotes);
    setFollowersCount(followerProfiles.length);
  }, [
    followerProfiles.length,
    initialBookmarkedPosts,
    initialPosts,
    initialProfile,
    initialRetweetedPosts,
    initialWallNotes,
  ]);

  useEffect(() => {
    const supabase = createClient();

    function applyToAllPostLists(
      updater: (list: PostWithMeta[]) => PostWithMeta[]
    ) {
      setPosts(updater);
      setRetweetedPosts(updater);
      setBookmarkedPosts(updater);
    }

    const channel = supabase
      .channel(`profile-realtime-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "posts",
          filter: `user_id=eq.${profile.id}`,
        },
        async (payload) => {
          const newRow = payload.new as { id?: string; is_anonymous?: boolean };
          if (!newRow.id || newRow.is_anonymous) return;

          const fullPost = await fetchHydratedPostById(
            supabase,
            newRow.id,
            currentUserId
          );
          if (!fullPost) return;
          setPosts((prev) => {
            if (prev.some((p) => p.id === fullPost.id)) return prev;
            return [fullPost, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "posts",
        },
        (payload) => {
          const updated = payload.new as {
            id?: string;
            content?: string;
            edited_at?: string | null;
          };
          if (!updated.id) return;
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === updated.id
                ? {
                    ...post,
                    content:
                      typeof updated.content === "string"
                        ? updated.content
                        : post.content,
                    edited_at: updated.edited_at ?? post.edited_at,
                  }
                : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "posts",
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          applyToAllPostLists((prev) => prev.filter((p) => p.id !== deletedId));
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "likes" },
        (payload) => {
          const newLike = payload.new as Partial<LikeRecord>;
          if (!newLike.id || !newLike.post_id || !newLike.user_id) return;
          const record: LikeRecord = {
            id: newLike.id,
            post_id: newLike.post_id,
            user_id: newLike.user_id,
          };
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === record.post_id ? addLikeToPost(post, record) : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "likes" },
        (payload) => {
          const oldLike = payload.old as Partial<LikeRecord>;
          if (!oldLike.id && !oldLike.user_id) return;
          applyToAllPostLists((prev) =>
            prev.map((post) => {
              if (oldLike.post_id && post.id !== oldLike.post_id) return post;
              return removeLikeFromPost(post, {
                id: oldLike.id,
                user_id: oldLike.user_id,
              });
            })
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "retweets" },
        (payload) => {
          const newRt = payload.new as Partial<RetweetRecord>;
          if (!newRt.id || !newRt.post_id || !newRt.user_id) return;
          const record: RetweetRecord = {
            id: newRt.id,
            post_id: newRt.post_id,
            user_id: newRt.user_id,
          };
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === record.post_id ? addRetweetToPost(post, record) : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "retweets" },
        (payload) => {
          const oldRt = payload.old as Partial<RetweetRecord>;
          if (!oldRt.id && !oldRt.user_id) return;
          applyToAllPostLists((prev) =>
            prev.map((post) => {
              if (oldRt.post_id && post.id !== oldRt.post_id) return post;
              return removeRetweetFromPost(post, {
                id: oldRt.id,
                user_id: oldRt.user_id,
              });
            })
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "salseo_reactions" },
        (payload) => {
          const newS = payload.new as Partial<SalseoRecord>;
          if (!newS.id || !newS.post_id || !newS.user_id) return;
          const record: SalseoRecord = {
            id: newS.id,
            post_id: newS.post_id,
            user_id: newS.user_id,
          };
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === record.post_id ? addSalseoToPost(post, record) : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "salseo_reactions" },
        (payload) => {
          const oldS = payload.old as Partial<SalseoRecord>;
          if (!oldS.id && !oldS.user_id) return;
          applyToAllPostLists((prev) =>
            prev.map((post) => {
              if (oldS.post_id && post.id !== oldS.post_id) return post;
              return removeSalseoFromPost(post, {
                id: oldS.id,
                user_id: oldS.user_id,
              });
            })
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "replies" },
        (payload) => {
          const postId = (payload.new as { post_id?: string }).post_id;
          if (!postId) return;
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === postId
                ? { ...post, reply_count: post.reply_count + 1 }
                : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "replies" },
        (payload) => {
          const postId = (payload.old as { post_id?: string }).post_id;
          if (!postId) return;
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === postId
                ? { ...post, reply_count: Math.max(0, post.reply_count - 1) }
                : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "profile_wall_notes",
          filter: `profile_id=eq.${profile.id}`,
        },
        async (payload) => {
          const insertedId = (payload.new as { id?: string }).id;
          if (!insertedId) return;
          const { data } = await supabase
            .from("profile_wall_notes")
            .select(WALL_NOTE_SELECT_FIELDS)
            .eq("id", insertedId)
            .maybeSingle();
          if (!data) return;
          const note = normalizeWallNoteRow(data as unknown as RawWallNoteRow);
          setWallNotes((prev) => {
            if (prev.some((n) => n.id === note.id)) return prev;
            return [note, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "profile_wall_notes",
          filter: `profile_id=eq.${profile.id}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setWallNotes((prev) => prev.filter((n) => n.id !== deletedId));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, profile.id]);

  const activePostSetter =
    activeTab === "retweets"
      ? setRetweetedPosts
      : activeTab === "bookmarks"
        ? setBookmarkedPosts
        : setPosts;

  const {
    toggleLike,
    toggleRetweet,
    toggleSalseo,
    toggleBookmark,
    editPost,
    deletePost,
    togglePin,
  } = usePostInteractions({
    currentUserId,
    pinnedPostId: profile.pinned_post_id,
    setPosts: activePostSetter,
    setFeedback,
    onPinnedChange: (nextPinnedId) => {
      setProfile((prev) => ({ ...prev, pinned_post_id: nextPinnedId }));
    },
    onBookmarkChange: (targetPost, isBookmarked) => {
      const syncBookmark = (list: PostWithMeta[]) =>
        list.map((p) =>
          p.id === targetPost.id ? { ...p, is_bookmarked: isBookmarked } : p
        );
      setPosts(syncBookmark);
      setRetweetedPosts(syncBookmark);

      if (isOwnProfile) {
        setBookmarkedPosts((prev) => {
          if (!isBookmarked) {
            return prev.filter((p) => p.id !== targetPost.id);
          }
          if (prev.some((p) => p.id === targetPost.id)) {
            return syncBookmark(prev);
          }
          return [{ ...targetPost, is_bookmarked: true }, ...prev];
        });
      }
    },
  });

  const sortedPosts = useMemo(() => {
    if (!profile.pinned_post_id) return posts;
    const pinned = posts.find((p) => p.id === profile.pinned_post_id);
    if (!pinned) return posts;
    return [pinned, ...posts.filter((p) => p.id !== profile.pinned_post_id)];
  }, [posts, profile.pinned_post_id]);

  async function handleSaveProfile() {
    if (!isOwnProfile || savingProfile) return;
    setSavingProfile(true);
    setFeedback(null);

    const trimmedBio = bioDraft.trim();
    const trimmedEmoji = moodEmojiDraft.trim();
    const trimmedMoodText = moodTextDraft.trim();

    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        bio: trimmedBio,
        mood_emoji: trimmedEmoji,
        mood_text: trimmedMoodText,
        updated_at: new Date().toISOString(),
      })
      .eq("id", profile.id);

    setSavingProfile(false);

    if (error) {
      setFeedback("No se pudo guardar el perfil.");
      return;
    }

    setProfile((prev) => ({
      ...prev,
      bio: trimmedBio,
      mood_emoji: trimmedEmoji,
      mood_text: trimmedMoodText,
    }));
    setEditingProfile(false);
  }

  async function handleSubmitWallNote(event: React.FormEvent) {
    event.preventDefault();
    if (!currentProfile || !wallNoteText.trim() || submittingWallNote) return;

    setSubmittingWallNote(true);
    setFeedback(null);

    const supabase = createClient();
    const { data, error } = await supabase
      .from("profile_wall_notes")
      .insert({
        profile_id: profile.id,
        author_id: currentProfile.id,
        content: wallNoteText.trim(),
      })
      .select(WALL_NOTE_SELECT_FIELDS)
      .single();

    setSubmittingWallNote(false);

    if (error || !data) {
      setFeedback("No se pudo dejar la firma en el muro.");
      return;
    }

    const created = normalizeWallNoteRow(data as unknown as RawWallNoteRow);
    setWallNotes((prev) => {
      if (prev.some((n) => n.id === created.id)) return prev;
      return [created, ...prev];
    });
    setWallNoteText("");
  }

  async function handleDeleteWallNote(noteId: string) {
    if (!currentUserId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("profile_wall_notes")
      .delete()
      .eq("id", noteId);

    if (error) {
      setFeedback("No se pudo borrar la firma.");
      return;
    }

    setWallNotes((prev) => prev.filter((n) => n.id !== noteId));
  }

  const hasMood = Boolean(profile.mood_emoji) || Boolean(profile.mood_text);
  const modalUsers =
    followModal === "followers" ? followerProfiles : followingProfiles;

  return (
    <div>
      {/* Barra superior */}
      <header className="sticky top-0 z-20 flex items-center gap-4 border-b border-[#2f3336] bg-[#000000]/85 px-4 py-2.5 backdrop-blur-md">
        <Link
          href="/"
          aria-label="Volver al inicio"
          className="rounded-full p-2 text-[#e7e9ea] transition hover:bg-[#16181c]"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold tracking-tight text-white">
            {displayName}
          </h1>
          <p className="text-xs text-[#71767b]">
            {posts.length}{" "}
            {posts.length === 1 ? "publicación" : "publicaciones"}
          </p>
        </div>
      </header>

      {/* Portada y cabecera del perfil */}
      <div>
        <div className="h-32 w-full bg-gradient-to-r from-[#0b192c] via-[#132f54] to-[#1d9bf0]/40 sm:h-40" />

        <div className="border-b border-[#2f3336] px-4 pb-4">
          <div className="-mt-12 flex items-end justify-between gap-3">
            <Avatar
              src={profile.avatar_url}
              alt={displayName}
              size="xl"
              className="border-4 border-[#000000] ring-0"
            />

            {isOwnProfile ? (
              !editingProfile && (
                <button
                  type="button"
                  onClick={() => setEditingProfile(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#16181c]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Editar perfil y estado</span>
                </button>
              )
            ) : (
              <FollowButton
                targetUserId={profile.id}
                currentUserId={currentUserId}
                initialFollowing={isFollowingInitial}
                onChange={(nextFollowing) => {
                  setFollowersCount((prev) =>
                    nextFollowing ? prev + 1 : Math.max(0, prev - 1)
                  );
                }}
              />
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-extrabold text-white">{displayName}</h2>
            {hasMood && !editingProfile && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1d9bf0]/30 bg-[#1d9bf0]/10 px-2.5 py-0.5 text-xs font-medium text-[#e7e9ea]">
                {profile.mood_emoji && <span>{profile.mood_emoji}</span>}
                {profile.mood_text && <span>{profile.mood_text}</span>}
              </span>
            )}
          </div>
          <p className="text-sm text-[#71767b]">@{profile.username}</p>

          {editingProfile ? (
            <div className="mt-3 space-y-3 rounded-2xl border border-[#2f3336] bg-[#16181c] p-3.5">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">
                    Estado / Mood actual
                  </label>
                  {(moodEmojiDraft || moodTextDraft) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoodEmojiDraft("");
                        setMoodTextDraft("");
                      }}
                      className="text-[11px] text-[#71767b] hover:text-rose-400"
                    >
                      Limpiar estado
                    </button>
                  )}
                </div>

                <div className="mb-2 flex flex-wrap gap-1.5">
                  {MOOD_PRESETS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setMoodEmojiDraft(emoji)}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm transition ${
                        moodEmojiDraft === emoji
                          ? "bg-[#1d9bf0]/25 ring-1 ring-[#1d9bf0]"
                          : "bg-black/40 hover:bg-white/10"
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={moodEmojiDraft}
                    onChange={(e) => setMoodEmojiDraft(e.target.value)}
                    maxLength={8}
                    placeholder="😎"
                    aria-label="Emoji de estado"
                    className="w-14 rounded-xl border border-[#2f3336] bg-black/40 px-2.5 py-1.5 text-center text-sm text-white focus:border-[#1d9bf0] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={moodTextDraft}
                    onChange={(e) => setMoodTextDraft(e.target.value)}
                    maxLength={MAX_MOOD_TEXT_LENGTH}
                    placeholder="Ej: jugando ranked, estudiando, tomando café..."
                    aria-label="Texto de estado"
                    className="min-w-0 flex-1 rounded-xl border border-[#2f3336] bg-black/40 px-3 py-1.5 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white">
                  Biografía
                </label>
                <textarea
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  maxLength={MAX_BIO_LENGTH}
                  rows={2}
                  placeholder="Cuéntale algo breve a tus amigos..."
                  className="w-full resize-none rounded-xl border border-[#2f3336] bg-black/40 p-2.5 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                />
                <span className="text-[11px] text-[#71767b] tabular-nums">
                  {MAX_BIO_LENGTH - bioDraft.length} caracteres restantes
                </span>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProfile(false);
                    setBioDraft(profile.bio ?? "");
                    setMoodEmojiDraft(profile.mood_emoji ?? "");
                    setMoodTextDraft(profile.mood_text ?? "");
                  }}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[#e7e9ea] hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1 rounded-full bg-[#1d9bf0] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1a8cd8] disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {savingProfile ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </div>
          ) : (
            profile.bio && (
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#e7e9ea]">
                {profile.bio}
              </p>
            )
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#71767b]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Se unió en {formatJoinMonth(profile.created_at)}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
            <button
              type="button"
              onClick={() => setFollowModal("following")}
              className="hover:underline"
            >
              <strong className="text-white tabular-nums">
                {followingProfiles.length}
              </strong>{" "}
              <span className="text-[#71767b]">Siguiendo</span>
            </button>
            <button
              type="button"
              onClick={() => setFollowModal("followers")}
              className="hover:underline"
            >
              <strong className="text-white tabular-nums">
                {followersCount}
              </strong>{" "}
              <span className="text-[#71767b]">Seguidores</span>
            </button>
            <span>
              <strong className="text-white tabular-nums">
                {posts.length}
              </strong>{" "}
              <span className="text-[#71767b]">Publicaciones</span>
            </span>
            <span>
              <strong className="text-white tabular-nums">
                {totalLikesReceived}
              </strong>{" "}
              <span className="text-[#71767b]">Me gusta</span>
            </span>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between border-b border-[#2f3336] bg-[#1d9bf0]/10 px-4 py-2.5 text-xs text-[#1d9bf0]"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-semibold hover:underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Pestañas del perfil */}
      <div
        className={`grid border-b border-[#2f3336] text-xs font-semibold sm:text-sm ${
          isOwnProfile ? "grid-cols-4" : "grid-cols-3"
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveTab("posts")}
          className={`relative py-3 text-center transition hover:bg-white/[0.03] ${
            activeTab === "posts" ? "text-white" : "text-[#71767b]"
          }`}
        >
          Posts
          {activeTab === "posts" && (
            <span className="absolute bottom-0 left-1/2 h-1 w-12 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("retweets")}
          className={`relative py-3 text-center transition hover:bg-white/[0.03] ${
            activeTab === "retweets" ? "text-white" : "text-[#71767b]"
          }`}
        >
          Retuits ({retweetedPosts.length})
          {activeTab === "retweets" && (
            <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("wall")}
          className={`relative py-3 text-center transition hover:bg-white/[0.03] ${
            activeTab === "wall" ? "text-white" : "text-[#71767b]"
          }`}
        >
          Muro ({wallNotes.length})
          {activeTab === "wall" && (
            <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
          )}
        </button>

        {isOwnProfile && (
          <button
            type="button"
            onClick={() => setActiveTab("bookmarks")}
            className={`relative inline-flex items-center justify-center gap-1 py-3 text-center transition hover:bg-white/[0.03] ${
              activeTab === "bookmarks" ? "text-white" : "text-[#71767b]"
            }`}
          >
            <Lock className="h-3 w-3 text-[#71767b]" />
            <span>Guardados</span>
            {activeTab === "bookmarks" && (
              <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
            )}
          </button>
        )}
      </div>

      {/* Contenido de cada pestaña */}
      {activeTab === "posts" &&
        (sortedPosts.length === 0 ? (
          <div className="px-4 py-14 text-center text-sm text-[#71767b]">
            {isOwnProfile
              ? "Todavía no has publicado nada. ¡Vuelve al inicio y escribe tu primer post!"
              : `${displayName} aún no ha publicado ningún mensaje.`}
          </div>
        ) : (
          <div>
            {sortedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={currentUserId}
                isPinnedCard={profile.pinned_post_id === post.id}
                isPinnedByUser={profile.pinned_post_id === post.id}
                onToggleLike={toggleLike}
                onToggleRetweet={toggleRetweet}
                onQuote={(target) => {
                  if (!currentProfile) {
                    setFeedback("Inicia sesión con Discord para citar.");
                    return;
                  }
                  setQuotingPost(target);
                }}
                onToggleSalseo={toggleSalseo}
                onToggleBookmark={toggleBookmark}
                onEdit={editPost}
                onTogglePin={togglePin}
                onDelete={deletePost}
              />
            ))}
          </div>
        ))}

      {activeTab === "retweets" &&
        (retweetedPosts.length === 0 ? (
          <div className="px-4 py-14 text-center text-sm text-[#71767b]">
            {displayName} aún no ha retuiteado ninguna publicación.
          </div>
        ) : (
          <div>
            {retweetedPosts.map((post) => (
              <PostCard
                key={`rt-${post.id}`}
                post={post}
                currentUserId={currentUserId}
                retweetedByLabel={profile.username}
                onToggleLike={toggleLike}
                onToggleRetweet={toggleRetweet}
                onQuote={(target) => {
                  if (!currentProfile) {
                    setFeedback("Inicia sesión con Discord para citar.");
                    return;
                  }
                  setQuotingPost(target);
                }}
                onToggleSalseo={toggleSalseo}
                onToggleBookmark={toggleBookmark}
                onEdit={editPost}
                onDelete={deletePost}
              />
            ))}
          </div>
        ))}

      {activeTab === "wall" && (
        <div>
          {currentProfile ? (
            <form
              onSubmit={handleSubmitWallNote}
              className="border-b border-[#2f3336] px-4 py-3.5"
            >
              <div className="flex gap-3">
                <Avatar
                  src={currentProfile.avatar_url}
                  alt={getProfileDisplayName(currentProfile)}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <textarea
                    value={wallNoteText}
                    onChange={(e) => setWallNoteText(e.target.value)}
                    maxLength={MAX_WALL_NOTE_LENGTH}
                    rows={2}
                    placeholder={`Deja una firma o nota pública en el muro de ${displayName}...`}
                    className="w-full resize-none bg-transparent text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:outline-none"
                  />
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-[#71767b] tabular-nums">
                      {MAX_WALL_NOTE_LENGTH - wallNoteText.length} restantes
                    </span>
                    <button
                      type="submit"
                      disabled={
                        submittingWallNote ||
                        wallNoteText.trim().length === 0 ||
                        wallNoteText.length > MAX_WALL_NOTE_LENGTH
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#1a8cd8] disabled:opacity-50"
                    >
                      {submittingWallNote && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Firmar muro</span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-3 border-b border-[#2f3336] bg-[#16181c]/40 px-4 py-3.5">
              <p className="text-xs text-[#71767b]">
                Inicia sesión con Discord para dejar una firma en este muro.
              </p>
              <DiscordLoginButton compact />
            </div>
          )}

          {wallNotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <NotebookPen className="mb-2 h-6 w-6 text-[#1d9bf0]" />
              <p className="text-sm font-semibold text-white">
                El muro de firmas está vacío
              </p>
              <p className="mt-1 text-xs text-[#71767b]">
                Sé el primero en dejarle un recuerdo o mensaje a {displayName}.
              </p>
            </div>
          ) : (
            <div>
              {wallNotes.map((note) => {
                const noteAuthorName = getProfileDisplayName(note.author);
                const canDeleteNote =
                  currentUserId === note.author_id ||
                  currentUserId === note.profile_id;

                return (
                  <div
                    key={note.id}
                    className="border-b border-[#2f3336] px-4 py-3.5"
                  >
                    <div className="flex gap-3">
                      <Link
                        href={`/profile/${note.author.id}`}
                        className="shrink-0"
                      >
                        <Avatar
                          src={note.author.avatar_url}
                          alt={noteAuthorName}
                          size="sm"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5 text-xs">
                            <Link
                              href={`/profile/${note.author.id}`}
                              className="truncate font-bold text-white hover:underline"
                            >
                              {noteAuthorName}
                            </Link>
                            <span className="truncate text-[#71767b]">
                              @{note.author.username}
                            </span>
                            <span className="text-[#71767b]">·</span>
                            <span className="shrink-0 text-[#71767b]">
                              {formatRelativeTime(note.created_at)}
                            </span>
                          </div>
                          {canDeleteNote && (
                            <button
                              type="button"
                              onClick={() => handleDeleteWallNote(note.id)}
                              aria-label="Borrar firma"
                              className="rounded-full p-1 text-[#71767b] transition hover:bg-rose-500/10 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#e7e9ea]">
                          {note.content}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "bookmarks" && isOwnProfile && (
        <div>
          <div className="flex items-center gap-2 border-b border-[#2f3336] bg-[#16181c]/50 px-4 py-2.5 text-xs text-[#71767b]">
            <Lock className="h-3.5 w-3.5 text-[#1d9bf0]" />
            <span>
              Esta sección es privada: solo tú puedes ver tus posts guardados.
            </span>
          </div>

          {bookmarkedPosts.length === 0 ? (
            <div className="px-4 py-14 text-center text-sm text-[#71767b]">
              Aún no has guardado ningún post. Pulsa el icono de marcador en
              cualquier publicación para tenerla aquí a mano.
            </div>
          ) : (
            <div>
              {bookmarkedPosts.map((post) => (
                <PostCard
                  key={`bm-${post.id}`}
                  post={post}
                  currentUserId={currentUserId}
                  onToggleLike={toggleLike}
                  onToggleRetweet={toggleRetweet}
                  onQuote={(target) => setQuotingPost(target)}
                  onToggleSalseo={toggleSalseo}
                  onToggleBookmark={toggleBookmark}
                  onEdit={editPost}
                  onDelete={deletePost}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal de Seguidores / Siguiendo */}
      {followModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setFollowModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#2f3336] bg-[#000000] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#2f3336] px-4 py-3">
              <h3 className="text-base font-extrabold text-white">
                {followModal === "followers" ? "Seguidores" : "Siguiendo"}
              </h3>
              <button
                type="button"
                onClick={() => setFollowModal(null)}
                className="rounded-full p-1 text-[#71767b] hover:bg-[#16181c] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {modalUsers.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-[#71767b]">
                  {followModal === "followers"
                    ? "Aún no tiene seguidores."
                    : "Todavía no sigue a nadie."}
                </p>
              ) : (
                <ul className="space-y-1">
                  {modalUsers.map((person) => (
                    <li key={person.id}>
                      <Link
                        href={`/profile/${person.id}`}
                        onClick={() => setFollowModal(null)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2 transition hover:bg-[#16181c]"
                      >
                        <Avatar
                          src={person.avatar_url}
                          alt={getProfileDisplayName(person)}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-white">
                            {getProfileDisplayName(person)}
                          </p>
                          <p className="truncate text-xs text-[#71767b]">
                            @{person.username}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {quotingPost && currentProfile && (
        <QuotePostModal
          quotedPost={quotingPost}
          currentProfile={currentProfile}
          onClose={() => setQuotingPost(null)}
          onPostCreated={(newPost) => {
            if (isOwnProfile && !newPost.is_anonymous) {
              setPosts((prev) => [newPost, ...prev]);
            }
          }}
        />
      )}
    </div>
  );
}
