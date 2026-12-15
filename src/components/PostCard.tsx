"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Check,
  Heart,
  MessageCircle,
  Pencil,
  Pin,
  Quote,
  Repeat2,
  Trash2,
  VenetianMask,
  X,
} from "lucide-react";
import {
  MAX_POST_LENGTH,
  formatFullDate,
  formatRelativeTime,
  getProfileDisplayName,
} from "@/lib/utils";
import { primePostCache } from "@/lib/post-cache";
import type { PostWithMeta } from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { MentionText } from "@/components/MentionText";

interface PostCardProps {
  post: PostWithMeta;
  currentUserId: string | null;
  isPinnedCard?: boolean;
  retweetedByLabel?: string;
  salseoRank?: number;
  isPinnedByUser?: boolean;
  onToggleLike: (post: PostWithMeta) => void;
  onToggleRetweet?: (post: PostWithMeta) => void;
  onQuote?: (post: PostWithMeta) => void;
  onToggleSalseo?: (post: PostWithMeta) => void;
  onToggleBookmark?: (post: PostWithMeta) => void;
  onEdit?: (post: PostWithMeta, newContent: string) => Promise<boolean> | boolean;
  onTogglePin?: (post: PostWithMeta) => Promise<void> | void;
  onDelete: (post: PostWithMeta) => Promise<void> | void;
}

export function PostCard({
  post,
  currentUserId,
  isPinnedCard = false,
  retweetedByLabel,
  salseoRank,
  isPinnedByUser = false,
  onToggleLike,
  onToggleRetweet,
  onQuote,
  onToggleSalseo,
  onToggleBookmark,
  onEdit,
  onTogglePin,
  onDelete,
}: PostCardProps) {
  const router = useRouter();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(post.content);
  const [savingEdit, setSavingEdit] = useState(false);
  const [rtMenuOpen, setRtMenuOpen] = useState(false);
  const rtMenuRef = useRef<HTMLDivElement>(null);

  const isOwner = post.is_owner;
  const hasLiked =
    currentUserId !== null &&
    post.likes.some((like) => like.user_id === currentUserId);
  const hasRetweeted =
    currentUserId !== null &&
    post.retweets.some((rt) => rt.user_id === currentUserId);
  const hasSalseo =
    currentUserId !== null &&
    post.salseo_reactions.some((s) => s.user_id === currentUserId);

  const displayName = post.is_anonymous
    ? "Confesión anónima"
    : getProfileDisplayName(post.author);
  const hasAuthorMood =
    !post.is_anonymous &&
    (Boolean(post.author.mood_emoji) || Boolean(post.author.mood_text));

  useEffect(() => {
    setEditDraft(post.content);
  }, [post.content]);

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

  const prefetchedRef = useRef(false);

  function handlePrefetchPost() {
    primePostCache(post);
    if (!prefetchedRef.current) {
      prefetchedRef.current = true;
      router.prefetch(`/post/${post.id}`);
    }
  }

  function handleCardClick() {
    if (editing || confirmingDelete) return;
    primePostCache(post);
    router.push(`/post/${post.id}`);
  }

  async function handleConfirmDelete(event: React.MouseEvent) {
    event.stopPropagation();
    setDeleting(true);
    try {
      await onDelete(post);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  async function handleSaveEdit(event: React.FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!onEdit || savingEdit) return;

    const trimmed = editDraft.trim();
    if (!trimmed && !post.image_url && !post.quoted_post_id) return;
    if (trimmed.length > MAX_POST_LENGTH) return;

    setSavingEdit(true);
    const ok = await onEdit(post, trimmed);
    setSavingEdit(false);

    if (ok) {
      setEditing(false);
    }
  }

  const quoted = post.quoted_post;
  const quotedAuthorName = quoted
    ? quoted.is_anonymous
      ? "Confesión anónima"
      : getProfileDisplayName(quoted.author)
    : "";

  return (
    <article
      onClick={handleCardClick}
      onMouseEnter={handlePrefetchPost}
      onFocus={handlePrefetchPost}
      className="cursor-pointer border-b border-zinc-800/80 px-4 py-3.5 transition hover:bg-white/[0.025] md:border-[#2f3336]"
    >
      {/* Indicadores superiores contextuales */}
      {(isPinnedCard || retweetedByLabel || typeof salseoRank === "number") && (
        <div className="mb-2 flex flex-wrap items-center gap-3 pl-[52px] text-xs font-semibold text-[#71767b]">
          {isPinnedCard && (
            <span className="inline-flex items-center gap-1.5 text-[#1d9bf0]">
              <Pin className="h-3.5 w-3.5" />
              Post fijado
            </span>
          )}
          {retweetedByLabel && (
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <Repeat2 className="h-3.5 w-3.5" />
              Retuiteado por @{retweetedByLabel}
            </span>
          )}
          {typeof salseoRank === "number" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-300">
              👀 #{salseoRank} en Salseo
            </span>
          )}
        </div>
      )}

      <div className="flex gap-3">
        {post.is_anonymous ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-full bg-purple-600/20 text-purple-300 ring-1 ring-purple-500/40">
            <VenetianMask className="h-5 w-5" />
          </div>
        ) : (
          <Link
            href={`/profile/${post.author.id}`}
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 self-start"
          >
            <Avatar
              src={post.author.avatar_url}
              alt={displayName}
              size="md"
              className="transition hover:opacity-90"
            />
          </Link>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
              {post.is_anonymous ? (
                <>
                  <span className="font-bold text-purple-200">
                    {displayName}
                  </span>
                  <span className="text-[#71767b]">@anonimo</span>
                  <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[11px] font-semibold text-purple-300">
                    Confesión
                  </span>
                  {isOwner && (
                    <span className="rounded-full border border-purple-500/30 px-2 py-0.5 text-[10px] font-medium text-purple-200">
                      Tuyo (anónimo)
                    </span>
                  )}
                </>
              ) : (
                <>
                  <Link
                    href={`/profile/${post.author.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="truncate font-bold text-white hover:underline"
                  >
                    {displayName}
                  </Link>
                  <Link
                    href={`/profile/${post.author.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="truncate text-[#71767b]"
                  >
                    @{post.author.username}
                  </Link>
                  {hasAuthorMood && (
                    <span className="inline-flex max-w-[180px] items-center gap-1 truncate rounded-full border border-[#2f3336] bg-[#16181c] px-2 py-0.5 text-[11px] text-[#e7e9ea]/90">
                      <span>{post.author.mood_emoji}</span>
                      <span className="truncate">{post.author.mood_text}</span>
                    </span>
                  )}
                </>
              )}

              <span className="text-[#71767b]">·</span>
              <Link
                href={`/post/${post.id}`}
                prefetch={true}
                onClick={(e) => {
                  e.stopPropagation();
                  primePostCache(post);
                }}
                className="shrink-0 text-[#71767b] hover:underline"
              >
                {formatRelativeTime(post.created_at)}
              </Link>

              {post.edited_at && (
                <span
                  title={`Editado el ${formatFullDate(post.edited_at)}`}
                  className="text-xs text-[#71767b]"
                >
                  · editado
                </span>
              )}
            </div>

            {/* Acciones de dueño */}
            {isOwner && !confirmingDelete && !editing && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex shrink-0 items-center gap-0.5"
              >
                {!post.is_anonymous && onTogglePin && (
                  <button
                    type="button"
                    onClick={() => onTogglePin(post)}
                    aria-label={
                      isPinnedByUser ? "Desfijar del perfil" : "Fijar en tu perfil"
                    }
                    title={
                      isPinnedByUser ? "Desfijar del perfil" : "Fijar en tu perfil"
                    }
                    className={`rounded-full p-1.5 transition ${
                      isPinnedByUser
                        ? "text-[#1d9bf0] hover:bg-[#1d9bf0]/10"
                        : "text-[#71767b] hover:bg-[#1d9bf0]/10 hover:text-[#1d9bf0]"
                    }`}
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                )}

                {onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditDraft(post.content);
                      setEditing(true);
                    }}
                    aria-label="Editar publicación"
                    title="Editar publicación"
                    className="rounded-full p-1.5 text-[#71767b] transition hover:bg-[#1d9bf0]/10 hover:text-[#1d9bf0]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  aria-label="Borrar publicación"
                  title="Borrar publicación"
                  className="rounded-full p-1.5 text-[#71767b] transition hover:bg-rose-500/10 hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {confirmingDelete && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs"
            >
              <span className="text-rose-200">
                ¿Seguro que quieres borrar este post?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={deleting}
                  className="rounded-full px-2.5 py-1 font-medium text-[#e7e9ea] transition hover:bg-white/10"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                  className="rounded-full bg-rose-600 px-3 py-1 font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
                >
                  {deleting ? "Borrando..." : "Borrar"}
                </button>
              </div>
            </div>
          )}

          {editing ? (
            <form
              onSubmit={handleSaveEdit}
              onClick={(e) => e.stopPropagation()}
              className="mt-2 rounded-xl border border-[#2f3336] bg-[#16181c] p-3"
            >
              <textarea
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                maxLength={MAX_POST_LENGTH}
                rows={3}
                autoFocus
                className="w-full resize-none bg-transparent text-[15px] text-[#e7e9ea] focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-xs text-[#71767b] tabular-nums">
                  {MAX_POST_LENGTH - editDraft.length} restantes
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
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
              <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-normal text-[#e7e9ea]">
                <MentionText text={post.content} />
              </p>
            )
          )}

          {post.image_url && (
            <div className="mt-2.5 overflow-hidden rounded-2xl border border-[#2f3336] bg-[#16181c]">
              <img
                src={post.image_url}
                alt={`Imagen publicada por ${displayName}`}
                loading="lazy"
                className="max-h-[460px] w-full object-cover"
              />
            </div>
          )}

          {/* Post citado embebido */}
          {quoted && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                router.push(`/post/${quoted.id}`);
              }}
              className="mt-2.5 cursor-pointer rounded-2xl border border-[#2f3336] bg-[#16181c]/50 p-3 transition hover:bg-[#16181c]"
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

              {quoted.image_url && (
                <div className="mt-2 overflow-hidden rounded-xl border border-[#2f3336]">
                  <img
                    src={quoted.image_url}
                    alt={`Imagen citada de ${quotedAuthorName}`}
                    loading="lazy"
                    className="max-h-56 w-full object-cover"
                  />
                </div>
              )}
            </div>
          )}

          {/* Insignia del Detector de salseo */}
          {post.salseo_reactions.length >= 2 && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
              <span>👀 Detector de salseo</span>
              <span className="text-amber-200/80">· Posible indirecta</span>
            </div>
          )}

          {/* Barra de interacciones */}
          <div className="mt-3 flex items-center justify-between text-[#71767b]">
            <Link
              href={`/post/${post.id}`}
              prefetch={true}
              onClick={(e) => {
                e.stopPropagation();
                primePostCache(post);
              }}
              className="touch-manipulation group inline-flex h-8 items-center gap-1 text-xs leading-none transition hover:text-[#1d9bf0]"
              aria-label={`Ver respuestas (${post.reply_count})`}
            >
              <span className="inline-flex items-center justify-center rounded-full p-1.5 transition group-hover:bg-[#1d9bf0]/10">
                <MessageCircle className="h-4 w-4" />
              </span>
              <span className="tabular-nums">{post.reply_count}</span>
            </Link>

            {/* Retuit / Citar */}
            <div ref={rtMenuRef} className="relative flex items-center">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onQuote) {
                    setRtMenuOpen((prev) => !prev);
                  } else {
                    onToggleRetweet?.(post);
                  }
                }}
                aria-label={`Retuitear o citar (${post.retweets.length})`}
                className={`group inline-flex h-8 items-center gap-1 text-xs leading-none transition ${
                  hasRetweeted ? "text-emerald-400" : "hover:text-emerald-400"
                }`}
              >
                <span className="inline-flex items-center justify-center rounded-full p-1.5 transition group-hover:bg-emerald-500/10">
                  <Repeat2 className="h-4 w-4" />
                </span>
                <span className="tabular-nums">{post.retweets.length}</span>
              </button>

              {rtMenuOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-full left-0 z-30 mb-1.5 w-44 overflow-hidden rounded-xl border border-[#2f3336] bg-[#000000] py-1 shadow-xl"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setRtMenuOpen(false);
                      onToggleRetweet?.(post);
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
                      onQuote?.(post);
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-semibold text-[#e7e9ea] transition hover:bg-[#16181c]"
                  >
                    <Quote className="h-4 w-4 text-[#1d9bf0]" />
                    <span>Citar post</span>
                  </button>
                </div>
              )}
            </div>

            {/* Me gusta */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleLike(post);
              }}
              aria-label={hasLiked ? "Quitar me gusta" : "Dar me gusta"}
              className={`group inline-flex h-8 items-center gap-1 text-xs leading-none transition ${
                hasLiked ? "text-rose-500" : "hover:text-rose-500"
              }`}
            >
              <span className="inline-flex items-center justify-center rounded-full p-1.5 transition group-hover:bg-rose-500/10">
                <Heart
                  className={`h-4 w-4 transition ${
                    hasLiked ? "fill-rose-500 text-rose-500" : ""
                  }`}
                />
              </span>
              <span className="tabular-nums">{post.likes.length}</span>
            </button>

            {/* Detector de salseo (👀) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSalseo?.(post);
              }}
              title="Detector de salseo / indirecta"
              aria-label={`Marcar salseo (${post.salseo_reactions.length})`}
              className={`group inline-flex h-8 items-center gap-1 rounded-full px-2 text-xs leading-none transition ${
                hasSalseo
                  ? "bg-amber-500/15 font-semibold text-amber-300"
                  : "hover:bg-amber-500/10 hover:text-amber-300"
              }`}
            >
              <span className="text-sm leading-none">👀</span>
              <span className="tabular-nums">
                {post.salseo_reactions.length}
              </span>
            </button>

            {/* Guardar en favoritos (Bookmark) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleBookmark?.(post);
              }}
              title={
                post.is_bookmarked
                  ? "Quitar de guardados"
                  : "Guardar en favoritos"
              }
              aria-label={
                post.is_bookmarked
                  ? "Quitar de guardados"
                  : "Guardar en favoritos"
              }
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition ${
                post.is_bookmarked
                  ? "text-[#1d9bf0] hover:bg-[#1d9bf0]/10"
                  : "hover:bg-[#1d9bf0]/10 hover:text-[#1d9bf0]"
              }`}
            >
              <Bookmark
                className={`h-4 w-4 ${
                  post.is_bookmarked ? "fill-[#1d9bf0] text-[#1d9bf0]" : ""
                }`}
              />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
