"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { MessageSquarePlus, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { primePostCacheList } from "@/lib/post-cache";
import { getProfileDisplayName } from "@/lib/utils";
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
import type {
  LikeRecord,
  PostWithMeta,
  Profile,
  RetweetRecord,
  SalseoRecord,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import { PostCard } from "@/components/PostCard";
import { PostComposer } from "@/components/PostComposer";
import { QuotePostModal } from "@/components/QuotePostModal";
import { SantaHatIcon } from "@/components/SantaHatIcon";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

type FeedTab = "global" | "following" | "salseo";

interface FeedClientCache {
  userId: string | null;
  posts: PostWithMeta[] | null;
  followingIds: string[] | null;
  activeTab: FeedTab;
}

const feedClientCache: FeedClientCache = {
  userId: null,
  posts: null,
  followingIds: null,
  activeTab: "global",
};

interface FeedClientProps {
  initialPosts: PostWithMeta[];
  currentProfile: Profile | null;
  initialFollowingIds: string[];
}

export function FeedClient({
  initialPosts,
  currentProfile,
  initialFollowingIds,
}: FeedClientProps) {
  const currentUserId = currentProfile?.id ?? null;
  const sameCachedUser = feedClientCache.userId === currentUserId;

  const [posts, setPosts] = useState<PostWithMeta[]>(() =>
    initialPosts.length > 0
      ? initialPosts
      : sameCachedUser && feedClientCache.posts
        ? feedClientCache.posts
        : initialPosts
  );
  const [activeTab, setActiveTab] = useState<FeedTab>(
    () => feedClientCache.activeTab
  );
  const [followingIds, setFollowingIds] = useState<string[]>(() =>
    initialFollowingIds.length > 0
      ? initialFollowingIds
      : sameCachedUser && feedClientCache.followingIds
        ? feedClientCache.followingIds
        : initialFollowingIds
  );
  const [pinnedPostId, setPinnedPostId] = useState<string | null>(
    currentProfile?.pinned_post_id ?? null
  );
  const [quotingPost, setQuotingPost] = useState<PostWithMeta | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const bookmarkedIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    bookmarkedIdsRef.current = new Set(
      posts.filter((p) => p.is_bookmarked).map((p) => p.id)
    );
    feedClientCache.userId = currentUserId;
    feedClientCache.posts = posts;
    primePostCacheList(posts);
  }, [currentUserId, posts]);

  useEffect(() => {
    feedClientCache.followingIds = followingIds;
  }, [followingIds]);

  useEffect(() => {
    feedClientCache.activeTab = activeTab;
  }, [activeTab]);

  useEffect(() => {
    setPosts(initialPosts);
  }, [initialPosts]);

  useEffect(() => {
    setFollowingIds(initialFollowingIds);
  }, [initialFollowingIds]);

  useEffect(() => {
    setPinnedPostId(currentProfile?.pinned_post_id ?? null);
  }, [currentProfile?.pinned_post_id]);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`feed-realtime-${Date.now()}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "posts" },
        async (payload) => {
          const insertedId = (payload.new as { id?: string }).id;
          if (!insertedId) return;

          const fullPost = await fetchHydratedPostById(
            supabase,
            insertedId,
            currentUserId,
            bookmarkedIdsRef.current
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
        { event: "UPDATE", schema: "public", table: "posts" },
        (payload) => {
          const updated = payload.new as {
            id?: string;
            content?: string;
            edited_at?: string | null;
          };
          if (!updated.id) return;

          setPosts((prev) =>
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
        { event: "DELETE", schema: "public", table: "posts" },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setPosts((prev) => prev.filter((p) => p.id !== deletedId));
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
          setPosts((prev) =>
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
          setPosts((prev) =>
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
          setPosts((prev) =>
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
          setPosts((prev) =>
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
          const newSalseo = payload.new as Partial<SalseoRecord>;
          if (!newSalseo.id || !newSalseo.post_id || !newSalseo.user_id) return;
          const record: SalseoRecord = {
            id: newSalseo.id,
            post_id: newSalseo.post_id,
            user_id: newSalseo.user_id,
          };
          setPosts((prev) =>
            prev.map((post) =>
              post.id === record.post_id
                ? addSalseoToPost(post, record)
                : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "salseo_reactions" },
        (payload) => {
          const oldSalseo = payload.old as Partial<SalseoRecord>;
          if (!oldSalseo.id && !oldSalseo.user_id) return;
          setPosts((prev) =>
            prev.map((post) => {
              if (oldSalseo.post_id && post.id !== oldSalseo.post_id) return post;
              return removeSalseoFromPost(post, {
                id: oldSalseo.id,
                user_id: oldSalseo.user_id,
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
          setPosts((prev) =>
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
          setPosts((prev) =>
            prev.map((post) =>
              post.id === postId
                ? { ...post, reply_count: Math.max(0, post.reply_count - 1) }
                : post
            )
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId]);

  useEffect(() => {
    if (!currentUserId) return;
    const supabase = createClient();

    const followsChannel = supabase
      .channel(`feed-follows-${currentUserId}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "follows",
          filter: `follower_id=eq.${currentUserId}`,
        },
        (payload) => {
          const followingId = (payload.new as { following_id?: string })
            .following_id;
          if (!followingId) return;
          setFollowingIds((prev) =>
            prev.includes(followingId) ? prev : [...prev, followingId]
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "follows",
          filter: `follower_id=eq.${currentUserId}`,
        },
        (payload) => {
          const followingId = (payload.old as { following_id?: string })
            .following_id;
          if (!followingId) return;
          setFollowingIds((prev) => prev.filter((id) => id !== followingId));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(followsChannel);
    };
  }, [currentUserId]);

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
    pinnedPostId,
    setPosts,
    setFeedback,
    onPinnedChange: setPinnedPostId,
  });

  function handlePostCreated(newPost: PostWithMeta) {
    setPosts((prev) => {
      if (prev.some((p) => p.id === newPost.id)) return prev;
      return [newPost, ...prev];
    });
  }

  function handleOpenQuote(post: PostWithMeta) {
    if (!currentProfile) {
      setFeedback("Inicia sesión con Discord para citar publicaciones.");
      return;
    }
    setQuotingPost(post);
  }

  const followingSet = useMemo(() => new Set(followingIds), [followingIds]);

  const postsByTab = useMemo<Record<FeedTab, PostWithMeta[]>>(() => {
    const following = posts.filter((post) => {
      const authorFollowed =
        !post.is_anonymous && followingSet.has(post.user_id);
      const retweetedByFollowed = post.retweets.some((rt) =>
        followingSet.has(rt.user_id)
      );
      return authorFollowed || retweetedByFollowed;
    });

    const salseo = [...posts]
      .filter((post) => post.salseo_reactions.length > 0)
      .sort((a, b) => {
        const diff = b.salseo_reactions.length - a.salseo_reactions.length;
        if (diff !== 0) return diff;
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });

    return {
      global: posts,
      following,
      salseo,
    };
  }, [posts, followingSet]);

  const displayedPosts = postsByTab[activeTab];

  return (
    <div>
      {/* Cabecera sticky con pestañas */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-black/80 pt-[env(safe-area-inset-top)] backdrop-blur-md md:z-20 md:border-[#2f3336] md:bg-[#000000]/85 md:pt-0">
        {/* Cabecera móvil compacta estilo X */}
        <div className="grid grid-cols-3 items-center px-4 py-2.5 md:hidden">
          <div className="flex items-center justify-start">
            {currentProfile ? (
              <Link
                href={`/profile/${currentProfile.id}`}
                prefetch={true}
                aria-label="Ir a mi perfil"
                className="touch-manipulation inline-flex items-center rounded-full transition active:scale-95"
              >
                <Avatar
                  src={currentProfile.avatar_url}
                  alt={getProfileDisplayName(currentProfile)}
                  size="sm"
                />
              </Link>
            ) : (
              <div className="h-8 w-8" aria-hidden="true" />
            )}
          </div>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="Volver arriba en Tuiter"
              className="touch-manipulation flex h-8 w-8 items-center justify-center rounded-full border border-zinc-800 bg-[#16181c] transition active:scale-95"
            >
              <SantaHatIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center justify-end gap-1.5">
            <div className="inline-flex items-center gap-1 rounded-full border border-zinc-800/90 bg-[#16181c]/80 px-2 py-0.5 text-[11px] font-medium text-[#e7e9ea]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              <span>En vivo</span>
            </div>
            <ThemeSwitcher variant="icon" />
          </div>
        </div>

        {/* Cabecera de escritorio */}
        <div className="hidden items-center justify-between px-4 py-3 md:flex">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-white">
              Inicio
            </h1>
            <p className="text-xs text-[#71767b]">Feed de la comunidad</p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-2.5 py-1 text-[11px] font-medium text-[#e7e9ea]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              En vivo
            </div>
            <ThemeSwitcher variant="icon" />
          </div>
        </div>

        <div className="grid grid-cols-3 border-t border-zinc-800/80 text-sm font-semibold md:border-[#2f3336]">
          <button
            type="button"
            onClick={() => setActiveTab("global")}
            className={`touch-manipulation relative py-3 text-center transition hover:bg-white/[0.03] ${
              activeTab === "global" ? "text-white" : "text-[#71767b]"
            }`}
          >
            Global
            {activeTab === "global" && (
              <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("following")}
            className={`touch-manipulation relative py-3 text-center transition hover:bg-white/[0.03] ${
              activeTab === "following" ? "text-white" : "text-[#71767b]"
            }`}
          >
            Siguiendo
            {activeTab === "following" && (
              <span className="absolute bottom-0 left-1/2 h-1 w-16 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("salseo")}
            className={`touch-manipulation relative py-3 text-center transition hover:bg-white/[0.03] ${
              activeTab === "salseo" ? "text-amber-300" : "text-[#71767b]"
            }`}
          >
            Salseo 👀
            {activeTab === "salseo" && (
              <span className="absolute bottom-0 left-1/2 h-1 w-16 -translate-x-1/2 rounded-full bg-amber-400" />
            )}
          </button>
        </div>
      </header>

      {/* Caja de publicación o invitación a iniciar sesión */}
      {currentProfile ? (
        <PostComposer
          currentProfile={currentProfile}
          onPostCreated={handlePostCreated}
        />
      ) : (
        <div className="flex flex-col items-start justify-between gap-3 border-b border-zinc-800/80 bg-[#000000] px-4 py-4 sm:flex-row sm:items-center md:border-[#2f3336] md:bg-[#16181c]/50">
          <div>
            <p className="text-sm font-bold text-white">
              Únete a la conversación con tu cuenta de Discord
            </p>
            <p className="mt-0.5 text-xs text-[#71767b]">
              Publica mensajes, retuitea, suelta confesiones o marca el salseo
              en tiempo real.
            </p>
          </div>
          <DiscordLoginButton compact />
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between border-b border-zinc-800/80 bg-[#1d9bf0]/10 px-4 py-2.5 text-xs text-[#1d9bf0] md:border-[#2f3336]"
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

      {/* Lista de posts */}
      {displayedPosts.length === 0 ? (
        activeTab === "following" ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#16181c] text-[#1d9bf0]">
              <Users className="h-6 w-6" />
            </div>
            {currentProfile ? (
              <>
                <h2 className="text-base font-bold text-white">
                  Tu pestaña Siguiendo está vacía
                </h2>
                <p className="mt-1 max-w-sm text-sm text-[#71767b]">
                  Sigue a tus amigos desde la barra de Comunidad o entrando en
                  sus perfiles para ver aquí solo sus posts y retuits.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-base font-bold text-white">
                  Inicia sesión para ver a quién sigues
                </h2>
                <p className="mt-1 mb-4 max-w-sm text-sm text-[#71767b]">
                  Conecta tu cuenta de Discord para seguir a miembros de la
                  comunidad.
                </p>
                <DiscordLoginButton compact />
              </>
            )}
          </div>
        ) : activeTab === "salseo" ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-2xl">
              👀
            </div>
            <h2 className="text-base font-bold text-white">
              De momento no hay salseo
            </h2>
            <p className="mt-1 max-w-sm text-sm text-[#71767b]">
              Pulsa el botón 👀 en cualquier publicación sospechosa o indirecta
              para subirla al ranking de salseo.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#16181c] text-[#1d9bf0]">
              <MessageSquarePlus className="h-6 w-6" />
            </div>
            <h2 className="text-base font-bold text-white">
              Aún no hay publicaciones
            </h2>
            <p className="mt-1 max-w-sm text-sm text-[#71767b]">
              Sé el primero en romper el hielo y publicar algo para el grupo.
            </p>
          </div>
        )
      ) : (
        <div>
          {displayedPosts.map((post, index) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={currentUserId}
              salseoRank={activeTab === "salseo" ? index + 1 : undefined}
              isPinnedByUser={pinnedPostId === post.id}
              onToggleLike={toggleLike}
              onToggleRetweet={toggleRetweet}
              onQuote={handleOpenQuote}
              onToggleSalseo={toggleSalseo}
              onToggleBookmark={toggleBookmark}
              onEdit={editPost}
              onTogglePin={togglePin}
              onDelete={deletePost}
            />
          ))}
        </div>
      )}

      {quotingPost && currentProfile && (
        <QuotePostModal
          quotedPost={quotingPost}
          currentProfile={currentProfile}
          onClose={() => setQuotingPost(null)}
          onPostCreated={handlePostCreated}
        />
      )}
    </div>
  );
}
