"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bookmark,
  Check,
  Heart,
  Loader2,
  MessageCircle,
  Pencil,
  Pin,
  Quote,
  Repeat2,
  Trash2,
  VenetianMask,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  addLikeToPost,
  addRetweetToPost,
  addSalseoToPost,
  performDeletePost,
  performEditPost,
  performToggleBookmark,
  performToggleLike,
  performTogglePinPost,
  performToggleRetweet,
  performToggleSalseo,
  removeLikeFromPost,
  removeRetweetFromPost,
  removeSalseoFromPost,
} from "@/lib/post-actions";
import {
  MAX_POST_LENGTH,
  formatFullDate,
  formatRelativeTime,
  getProfileDisplayName,
} from "@/lib/utils";
import {
  REPLY_SELECT_FIELDS,
  normalizeReplyRow,
  type LikeRecord,
  type PostWithMeta,
  type Profile,
  type RawReplyRow,
  type ReplyWithAuthor,
  type RetweetRecord,
  type SalseoRecord,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import { MentionText } from "@/components/MentionText";
import { QuotePostModal } from "@/components/QuotePostModal";

interface PostDetailClientProps {
  initialPost: PostWithMeta;
  initialReplies: ReplyWithAuthor[];
  currentProfile: Profile | null;
}

export function PostDetailClient({
  initialPost,
  initialReplies,
  currentProfile,
}: PostDetailClientProps) {
  const router = useRouter();
  const [post, setPost] = useState<PostWithMeta>(initialPost);
  const [replies, setReplies] = useState<ReplyWithAuthor[]>(initialReplies);
  const [replyText, setReplyText] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);

  const [editingPost, setEditingPost] = useState(false);
  const [editDraft, setEditDraft] = useState(initialPost.content);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeletePost, setConfirmDeletePost] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);

  const [confirmDeleteReplyId, setConfirmDeleteReplyId] = useState<
    string | null
  >(null);
  const [deletingReplyId, setDeletingReplyId] = useState<string | null>(null);

  const [pinnedPostId, setPinnedPostId] = useState<string | null>(
    currentProfile?.pinned_post_id ?? null
  );
  const [rtMenuOpen, setRtMenuOpen] = useState(false);
  const [quotingPost, setQuotingPost] = useState<PostWithMeta | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const rtMenuRef = useRef<HTMLDivElement>(null);

  const currentUserId = currentProfile?.id ?? null;
  const isPostOwner = post.is_owner;
  const hasLiked =
    currentUserId !== null &&
    post.likes.some((like) => like.user_id === currentUserId);
  const hasRetweeted =
    currentUserId !== null &&
    post.retweets.some((rt) => rt.user_id === currentUserId);
  const hasSalseo =
    currentUserId !== null &&
    post.salseo_reactions.some((s) => s.user_id === currentUserId);
  const isPinned = pinnedPostId === post.id;

  const authorDisplayName = post.is_anonymous
    ? "Confesión anónima"
    : getProfileDisplayName(post.author);
  const hasAuthorMood =
    !post.is_anonymous &&
    (Boolean(post.author.mood_emoji) || Boolean(post.author.mood_text));

  useEffect(() => {
    setPost(initialPost);
    setEditDraft(initialPost.content);
  }, [initialPost]);

  useEffect(() => {
    if (!rtMenuOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        rtMenuRef.current &&
        !rtMenuRef.current.contains(event.target as Node)
      ) {
        setRtMenuOpen(false);
      }
    }
    window.addEventListener("mousedown", handleOutsideClick);
    return () => window.removeEventListener("mousedown", handleOutsideClick);
  }, [rtMenuOpen]);

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`post-thread-${post.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "replies",
          filter: `post_id=eq.${post.id}`,
        },
        async (payload) => {
          const insertedId = (payload.new as { id?: string }).id;
          if (!insertedId) return;

          const { data } = await supabase
            .from("replies")
            .select(REPLY_SELECT_FIELDS)
            .eq("id", insertedId)
            .maybeSingle();

          if (!data) return;
          const fullReply = normalizeReplyRow(data as unknown as RawReplyRow);

          setReplies((prev) => {
            if (prev.some((r) => r.id === fullReply.id)) return prev;
            return [...prev, fullReply];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "replies",
          filter: `post_id=eq.${post.id}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setReplies((prev) => prev.filter((r) => r.id !== deletedId));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "likes",
          filter: `post_id=eq.${post.id}`,
        },
        (payload) => {
          const newLike = payload.new as Partial<LikeRecord>;
          if (!newLike.id || !newLike.post_id || !newLike.user_id) return;
          setPost((prev) =>
            addLikeToPost(prev, {
              id: newLike.id!,
              post_id: newLike.post_id!,
              user_id: newLike.user_id!,
            })
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "likes",
          filter: `post_id=eq.${post.id}`,
        },
        (payload) => {
          const oldLike = payload.old as Partial<LikeRecord>;
          if (!oldLike.id && !oldLike.user_id) return;
          setPost((prev) =>
            removeLikeFromPost(prev, {
              id: oldLike.id,
              user_id: oldLike.user_id,
            })
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "retweets",
          filter: `post_id=eq.${post.id}`,
        },
        (payload) => {
          const newRt = payload.new as Partial<RetweetRecord>;
          if (!newRt.id || !newRt.post_id || !newRt.user_id) return;
          setPost((prev) =>
            addRetweetToPost(prev, {
              id: newRt.id!,
              post_id: newRt.post_id!,
              user_id: newRt.user_id!,
            })
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "retweets",
          filter: `post_id=eq.${post.id}`,
        },
        (payload) => {
          const oldRt = payload.old as Partial<RetweetRecord>;
          if (!oldRt.id && !oldRt.user_id) return;
          setPost((prev) =>
            removeRetweetFromPost(prev, {
              id: oldRt.id,
              user_id: oldRt.user_id,
            })
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "salseo_reactions",
          filter: `post_id=eq.${post.id}`,
        },
        (payload) => {
          const newSalseo = payload.new as Partial<SalseoRecord>;
          if (!newSalseo.id || !newSalseo.post_id || !newSalseo.user_id) return;
          setPost((prev) =>
            addSalseoToPost(prev, {
              id: newSalseo.id!,
              post_id: newSalseo.post_id!,
              user_id: newSalseo.user_id!,
            })
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "salseo_reactions",
          filter: `post_id=eq.${post.id}`,
        },
        (payload) => {
          const oldSalseo = payload.old as Partial<SalseoRecord>;
          if (!oldSalseo.id && !oldSalseo.user_id) return;
          setPost((prev) =>
            removeSalseoFromPost(prev, {
              id: oldSalseo.id,
              user_id: oldSalseo.user_id,
            })
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "posts",
          filter: `id=eq.${post.id}`,
        },
        (payload) => {
          const updated = payload.new as {
            content?: string;
            edited_at?: string | null;
          };
          setPost((prev) => ({
            ...prev,
            content:
              typeof updated.content === "string"
                ? updated.content
                : prev.content,
            edited_at: updated.edited_at ?? prev.edited_at,
          }));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "posts",
          filter: `id=eq.${post.id}`,
        },
        () => {
          router.push("/");
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [post.id, router]);

  async function handleToggleLike() {
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para dar me gusta.");
      return;
    }

    setFeedback(null);
    const existing = post.likes.find((l) => l.user_id === currentUserId);
    const optimistic: LikeRecord = {
      id: `temp-${currentUserId}-${post.id}`,
      post_id: post.id,
      user_id: currentUserId,
    };

    setPost((prev) =>
      existing
        ? removeLikeFromPost(prev, { user_id: currentUserId })
        : addLikeToPost(prev, optimistic)
    );

    const supabase = createClient();
    const { data, error } = await performToggleLike(
      supabase,
      post.id,
      currentUserId,
      existing
    );

    if (error) {
      setPost((prev) =>
        existing
          ? addLikeToPost(prev, existing)
          : removeLikeFromPost(prev, { user_id: currentUserId })
      );
      setFeedback("No se pudo actualizar el me gusta.");
      return;
    }

    if (data) {
      setPost((prev) => addLikeToPost(prev, data));
    }
  }

  async function handleToggleRetweet() {
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para retuitear.");
      return;
    }

    setFeedback(null);
    const existing = post.retweets.find((r) => r.user_id === currentUserId);
    const optimistic: RetweetRecord = {
      id: `temp-rt-${currentUserId}-${post.id}`,
      post_id: post.id,
      user_id: currentUserId,
    };

    setPost((prev) =>
      existing
        ? removeRetweetFromPost(prev, { user_id: currentUserId })
        : addRetweetToPost(prev, optimistic)
    );

    const supabase = createClient();
    const { data, error } = await performToggleRetweet(
      supabase,
      post.id,
      currentUserId,
      existing
    );

    if (error) {
      setPost((prev) =>
        existing
          ? addRetweetToPost(prev, existing)
          : removeRetweetFromPost(prev, { user_id: currentUserId })
      );
      setFeedback("No se pudo actualizar el retuit.");
      return;
    }

    if (data) {
      setPost((prev) => addRetweetToPost(prev, data));
    }
  }

  async function handleToggleSalseo() {
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para marcar salseo 👀.");
      return;
    }

    setFeedback(null);
    const existing = post.salseo_reactions.find(
      (s) => s.user_id === currentUserId
    );
    const optimistic: SalseoRecord = {
      id: `temp-salseo-${currentUserId}-${post.id}`,
      post_id: post.id,
      user_id: currentUserId,
    };

    setPost((prev) =>
      existing
        ? removeSalseoFromPost(prev, { user_id: currentUserId })
        : addSalseoToPost(prev, optimistic)
    );

    const supabase = createClient();
    const { data, error } = await performToggleSalseo(
      supabase,
      post.id,
      currentUserId,
      existing
    );

    if (error) {
      setPost((prev) =>
        existing
          ? addSalseoToPost(prev, existing)
          : removeSalseoFromPost(prev, { user_id: currentUserId })
      );
      setFeedback("No se pudo actualizar tu reacción 👀.");
      return;
    }

    if (data) {
      setPost((prev) => addSalseoToPost(prev, data));
    }
  }

  async function handleToggleBookmark() {
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para guardar posts.");
      return;
    }

    setFeedback(null);
    const prevState = post.is_bookmarked;
    setPost((prev) => ({ ...prev, is_bookmarked: !prevState }));

    const supabase = createClient();
    const { error } = await performToggleBookmark(
      supabase,
      post.id,
      currentUserId,
      prevState
    );

    if (error) {
      setPost((prev) => ({ ...prev, is_bookmarked: prevState }));
      setFeedback("No se pudo actualizar tus guardados.");
    }
  }

  async function handleSaveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!currentUserId || !isPostOwner || savingEdit) return;
    const trimmed = editDraft.trim();
    if (!trimmed && !post.image_url && !post.quoted_post_id) return;

    setSavingEdit(true);
    const supabase = createClient();
    const { editedAt, error } = await performEditPost(
      supabase,
      post.id,
      currentUserId,
      trimmed
    );
    setSavingEdit(false);

    if (error || !editedAt) {
      setFeedback("No se pudo editar la publicación.");
      return;
    }

    setPost((prev) => ({ ...prev, content: trimmed, edited_at: editedAt }));
    setEditingPost(false);
  }

  async function handleTogglePin() {
    if (!currentUserId || !isPostOwner || post.is_anonymous) return;

    const supabase = createClient();
    const { nextPinnedId, error } = await performTogglePinPost(
      supabase,
      currentUserId,
      post.id,
      isPinned
    );

    if (error) {
      setFeedback("No se pudo actualizar el post fijado.");
      return;
    }

    setPinnedPostId(nextPinnedId);
    setFeedback(
      nextPinnedId
        ? "Publicación fijada en tu perfil."
        : "Publicación desfijada de tu perfil."
    );
  }

  async function handleDeletePost() {
    if (!isPostOwner || !currentUserId) return;
    setDeletingPost(true);
    const supabase = createClient();
    const { error } = await performDeletePost(supabase, post, currentUserId);

    if (error) {
      setDeletingPost(false);
      setFeedback("No se pudo borrar la publicación.");
      return;
    }

    router.push("/");
    router.refresh();
  }

  async function handleReplySubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!currentProfile || !replyText.trim() || submittingReply) return;

    setSubmittingReply(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("replies")
        .insert({
          post_id: post.id,
          user_id: currentProfile.id,
          content: replyText.trim(),
        })
        .select(REPLY_SELECT_FIELDS)
        .single();

      if (error || !data) {
        throw new Error("No se pudo enviar la respuesta.");
      }

      const createdReply = normalizeReplyRow(data as unknown as RawReplyRow);
      setReplies((prev) => {
        if (prev.some((r) => r.id === createdReply.id)) return prev;
        return [...prev, createdReply];
      });
      setReplyText("");
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Error al enviar la respuesta."
      );
    } finally {
      setSubmittingReply(false);
    }
  }

  async function handleDeleteReply(replyId: string) {
    if (!currentUserId) return;
    setDeletingReplyId(replyId);

    const supabase = createClient();
    const { error } = await supabase
      .from("replies")
      .delete()
      .eq("id", replyId)
      .eq("user_id", currentUserId);

    setDeletingReplyId(null);
    setConfirmDeleteReplyId(null);

    if (error) {
      setFeedback("No se pudo borrar la respuesta.");
      return;
    }

    setReplies((prev) => prev.filter((r) => r.id !== replyId));
  }

  const replyRemaining = MAX_POST_LENGTH - replyText.length;
  const quoted = post.quoted_post;
  const quotedAuthorName = quoted
    ? quoted.is_anonymous
      ? "Confesión anónima"
      : getProfileDisplayName(quoted.author)
    : "";

  return (
    <div>
      {/* Barra superior */}
      <header className="sticky top-0 z-20 flex items-center gap-4 border-b border-[#2f3336] bg-[#000000]/85 px-4 py-3 backdrop-blur-md">
        <Link
          href="/"
          aria-label="Volver al inicio"
          className="rounded-full p-2 text-[#e7e9ea] transition hover:bg-[#16181c]"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-lg font-extrabold tracking-tight text-white">
          Hilo
        </h1>
      </header>

      {/* Publicación principal */}
      <article className="border-b border-[#2f3336] px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          {post.is_anonymous ? (
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-purple-600/20 text-purple-300 ring-1 ring-purple-500/40">
                <VenetianMask className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-purple-200">
                    {authorDisplayName}
                  </p>
                  <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[11px] font-semibold text-purple-300">
                    Confesión
                  </span>
                </div>
                <p className="text-sm text-[#71767b]">@anonimo</p>
              </div>
            </div>
          ) : (
            <Link
              href={`/profile/${post.author.id}`}
              className="flex items-center gap-3"
            >
              <Avatar
                src={post.author.avatar_url}
                alt={authorDisplayName}
                size="lg"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-white hover:underline">
                    {authorDisplayName}
                  </p>
                  {hasAuthorMood && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#2f3336] bg-[#16181c] px-2 py-0.5 text-[11px] text-[#e7e9ea]/90">
                      <span>{post.author.mood_emoji}</span>
                      <span>{post.author.mood_text}</span>
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#71767b]">@{post.author.username}</p>
              </div>
            </Link>
          )}

          {isPostOwner && !confirmDeletePost && !editingPost && (
            <div className="flex items-center gap-1">
              {!post.is_anonymous && (
                <button
                  type="button"
                  onClick={handleTogglePin}
                  title={isPinned ? "Desfijar del perfil" : "Fijar en tu perfil"}
                  className={`rounded-full p-2 transition ${
                    isPinned
                      ? "text-[#1d9bf0] hover:bg-[#1d9bf0]/10"
                      : "text-[#71767b] hover:bg-[#1d9bf0]/10 hover:text-[#1d9bf0]"
                  }`}
                >
                  <Pin className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditDraft(post.content);
                  setEditingPost(true);
                }}
                aria-label="Editar publicación"
                className="rounded-full p-2 text-[#71767b] transition hover:bg-[#1d9bf0]/10 hover:text-[#1d9bf0]"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeletePost(true)}
                aria-label="Borrar publicación"
                className="rounded-full p-2 text-[#71767b] transition hover:bg-rose-500/10 hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {confirmDeletePost && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs">
            <span className="text-rose-200">
              ¿Borrar este post permanentemente?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePost(false)}
                disabled={deletingPost}
                className="rounded-full px-2.5 py-1 text-[#e7e9ea] hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeletePost}
                disabled={deletingPost}
                className="rounded-full bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {deletingPost ? "Borrando..." : "Borrar"}
              </button>
            </div>
          </div>
        )}

        {editingPost ? (
          <form
            onSubmit={handleSaveEdit}
            className="mt-4 rounded-xl border border-[#2f3336] bg-[#16181c] p-3"
          >
            <textarea
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              maxLength={MAX_POST_LENGTH}
              rows={3}
              autoFocus
              className="w-full resize-none bg-transparent text-[16px] text-[#e7e9ea] focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs text-[#71767b] tabular-nums">
                {MAX_POST_LENGTH - editDraft.length} restantes
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingPost(false);
                    setEditDraft(post.content);
                  }}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-[#e7e9ea] hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    savingEdit ||
                    editDraft.length > MAX_POST_LENGTH ||
                    (!editDraft.trim() &&
                      !post.image_url &&
                      !post.quoted_post_id)
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-[#1d9bf0] px-3 py-1 text-xs font-bold text-white hover:bg-[#1a8cd8] disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {savingEdit ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </div>
          </form>
        ) : (
          post.content && (
            <p className="mt-4 whitespace-pre-wrap break-words text-[18px] leading-relaxed text-[#e7e9ea]">
              <MentionText text={post.content} />
            </p>
          )
        )}

        {post.image_url && (
          <div className="mt-3 overflow-hidden rounded-2xl border border-[#2f3336] bg-[#16181c]">
            <img
              src={post.image_url}
              alt={`Imagen de ${authorDisplayName}`}
              className="max-h-[540px] w-full object-cover"
            />
          </div>
        )}

        {quoted && (
          <Link
            href={`/post/${quoted.id}`}
            className="mt-3 block rounded-2xl border border-[#2f3336] bg-[#16181c]/50 p-3 transition hover:bg-[#16181c]"
          >
            <div className="flex items-center gap-2 text-xs">
              {quoted.is_anonymous ? (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-purple-600/20 text-purple-300">
                  <VenetianMask className="h-3 w-3" />
                </span>
              ) : (
                <Avatar
                  src={quoted.author.avatar_url}
                  alt={quotedAuthorName}
                  size="sm"
                  className="h-5 w-5 text-[10px]"
                />
              )}
              <span className="truncate font-bold text-white">
                {quotedAuthorName}
              </span>
              <span className="truncate text-[#71767b]">
                @{quoted.is_anonymous ? "anonimo" : quoted.author.username}
              </span>
              <span className="text-[#71767b]">·</span>
              <span className="shrink-0 text-[#71767b]">
                {formatRelativeTime(quoted.created_at)}
              </span>
            </div>
            {quoted.content && (
              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-[#e7e9ea]">
                <MentionText text={quoted.content} />
              </p>
            )}
          </Link>
        )}

        {post.salseo_reactions.length >= 2 && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
            <span>👀 Detector de salseo</span>
            <span className="text-amber-200/80">
              · {post.salseo_reactions.length} personas ven indirecta
            </span>
          </div>
        )}

        <p className="mt-4 border-b border-[#2f3336] pb-3 text-sm text-[#71767b]">
          {formatFullDate(post.created_at)}
          {post.edited_at && (
            <span className="ml-2 text-xs text-[#71767b]">
              · Editado ({formatFullDate(post.edited_at)})
            </span>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-5 border-b border-[#2f3336] py-3 text-sm">
          <div>
            <span className="font-bold text-white tabular-nums">
              {replies.length}
            </span>{" "}
            <span className="text-[#71767b]">
              {replies.length === 1 ? "Respuesta" : "Respuestas"}
            </span>
          </div>
          <div>
            <span className="font-bold text-white tabular-nums">
              {post.retweets.length}
            </span>{" "}
            <span className="text-[#71767b]">
              {post.retweets.length === 1 ? "Retuit" : "Retuits"}
            </span>
          </div>
          <div>
            <span className="font-bold text-white tabular-nums">
              {post.likes.length}
            </span>{" "}
            <span className="text-[#71767b]">Me gusta</span>
          </div>
          <div>
            <span className="font-bold text-amber-300 tabular-nums">
              {post.salseo_reactions.length}
            </span>{" "}
            <span className="text-[#71767b]">👀</span>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 text-[#71767b]">
          <div className="inline-flex h-9 items-center gap-1.5 text-sm leading-none">
            <MessageCircle className="h-5 w-5" />
            <span className="tabular-nums">{replies.length}</span>
          </div>

          <div ref={rtMenuRef} className="relative flex items-center">
            <button
              type="button"
              onClick={() => setRtMenuOpen((prev) => !prev)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm leading-none transition ${
                hasRetweeted
                  ? "text-emerald-400 hover:bg-emerald-500/10"
                  : "hover:bg-emerald-500/10 hover:text-emerald-400"
              }`}
            >
              <Repeat2 className="h-5 w-5" />
              <span className="tabular-nums">{post.retweets.length}</span>
            </button>

            {rtMenuOpen && (
              <div className="absolute bottom-full left-0 z-30 mb-1.5 w-44 overflow-hidden rounded-xl border border-[#2f3336] bg-[#000000] py-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setRtMenuOpen(false);
                    handleToggleRetweet();
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-semibold text-[#e7e9ea] transition hover:bg-[#16181c]"
                >
                  <Repeat2
                    className={`h-4 w-4 ${
                      hasRetweeted ? "text-emerald-400" : ""
                    }`}
                  />
                  <span>
                    {hasRetweeted ? "Deshacer retuit" : "Retuitear"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRtMenuOpen(false);
                    if (!currentProfile) {
                      setFeedback(
                        "Inicia sesión con Discord para citar publicaciones."
                      );
                      return;
                    }
                    setQuotingPost(post);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-semibold text-[#e7e9ea] transition hover:bg-[#16181c]"
                >
                  <Quote className="h-4 w-4 text-[#1d9bf0]" />
                  <span>Citar post</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleLike}
            aria-label={hasLiked ? "Quitar me gusta" : "Dar me gusta"}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm leading-none transition ${
              hasLiked
                ? "text-rose-500 hover:bg-rose-500/10"
                : "hover:bg-rose-500/10 hover:text-rose-500"
            }`}
          >
            <Heart
              className={`h-5 w-5 ${
                hasLiked ? "fill-rose-500 text-rose-500" : ""
              }`}
            />
            <span className="tabular-nums">{post.likes.length}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSalseo}
            title="Detector de salseo / indirecta"
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm leading-none transition ${
              hasSalseo
                ? "bg-amber-500/15 font-semibold text-amber-300"
                : "hover:bg-amber-500/10 hover:text-amber-300"
            }`}
          >
            <span className="leading-none">👀</span>
            <span className="tabular-nums">{post.salseo_reactions.length}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-label={
              post.is_bookmarked
                ? "Quitar de guardados"
                : "Guardar en favoritos"
            }
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition ${
              post.is_bookmarked
                ? "text-[#1d9bf0] hover:bg-[#1d9bf0]/10"
                : "hover:bg-[#1d9bf0]/10 hover:text-[#1d9bf0]"
            }`}
          >
            <Bookmark
              className={`h-5 w-5 ${
                post.is_bookmarked ? "fill-[#1d9bf0] text-[#1d9bf0]" : ""
              }`}
            />
          </button>
        </div>
      </article>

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

      {/* Caja de respuesta */}
      {currentProfile ? (
        <form
          onSubmit={handleReplySubmit}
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
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                maxLength={MAX_POST_LENGTH}
                rows={2}
                placeholder="Publica tu respuesta..."
                aria-label="Escribe una respuesta"
                className="w-full resize-none bg-transparent text-[15px] text-[#e7e9ea] placeholder:text-[#71767b] focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-end gap-3">
                <span
                  className={`text-xs tabular-nums ${
                    replyRemaining <= 20 ? "text-amber-400" : "text-[#71767b]"
                  }`}
                >
                  {replyRemaining}
                </span>
                <button
                  type="submit"
                  disabled={
                    submittingReply ||
                    replyText.trim().length === 0 ||
                    replyText.length > MAX_POST_LENGTH
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-4 py-1.5 text-sm font-bold text-white transition hover:bg-[#1a8cd8] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submittingReply && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Responder</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex items-center justify-between gap-3 border-b border-[#2f3336] bg-[#16181c]/40 px-4 py-3.5">
          <p className="text-xs text-[#71767b]">
            Inicia sesión con Discord para responder en este hilo.
          </p>
          <DiscordLoginButton compact />
        </div>
      )}

      {/* Lista de respuestas */}
      {replies.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-[#71767b]">
          Todavía no hay respuestas. ¡Anímate a comentar!
        </div>
      ) : (
        <div>
          {replies.map((reply) => {
            const replyAuthorName = getProfileDisplayName(reply.author);
            const isReplyOwner = currentUserId === reply.user_id;
            const isConfirming = confirmDeleteReplyId === reply.id;

            return (
              <div
                key={reply.id}
                className="border-b border-[#2f3336] px-4 py-3.5"
              >
                <div className="flex gap-3">
                  <Link
                    href={`/profile/${reply.author.id}`}
                    className="shrink-0 self-start"
                  >
                    <Avatar
                      src={reply.author.avatar_url}
                      alt={replyAuthorName}
                      size="md"
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 text-sm">
                        <Link
                          href={`/profile/${reply.author.id}`}
                          className="truncate font-bold text-white hover:underline"
                        >
                          {replyAuthorName}
                        </Link>
                        <Link
                          href={`/profile/${reply.author.id}`}
                          className="truncate text-[#71767b]"
                        >
                          @{reply.author.username}
                        </Link>
                        <span className="text-[#71767b]">·</span>
                        <span className="shrink-0 text-[#71767b]">
                          {formatRelativeTime(reply.created_at)}
                        </span>
                      </div>

                      {isReplyOwner && !isConfirming && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReplyId(reply.id)}
                          aria-label="Borrar respuesta"
                          className="rounded-full p-1.5 text-[#71767b] transition hover:bg-rose-500/10 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {isConfirming && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs">
                        <span className="text-rose-200">
                          ¿Borrar esta respuesta?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReplyId(null)}
                            className="rounded-full px-2 py-0.5 text-[#e7e9ea] hover:bg-white/10"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReply(reply.id)}
                            disabled={deletingReplyId === reply.id}
                            className="rounded-full bg-rose-600 px-2.5 py-0.5 font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                          >
                            {deletingReplyId === reply.id
                              ? "Borrando..."
                              : "Borrar"}
                          </button>
                        </div>
                      </div>
                    )}

                    <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-normal text-[#e7e9ea]">
                      <MentionText text={reply.content} />
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {quotingPost && currentProfile && (
        <QuotePostModal
          quotedPost={quotingPost}
          currentProfile={currentProfile}
          onClose={() => setQuotingPost(null)}
          onPostCreated={(newPost) => {
            router.push(`/post/${newPost.id}`);
          }}
        />
      )}
    </div>
  );
}
