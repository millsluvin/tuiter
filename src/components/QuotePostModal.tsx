"use client";

import { useEffect, useState } from "react";
import { Loader2, VenetianMask, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchHydratedPostById } from "@/lib/post-actions";
import { triggerPushEvent } from "@/lib/push-client";
import {
  MAX_POST_LENGTH,
  formatRelativeTime,
  getProfileDisplayName,
} from "@/lib/utils";
import type { PostWithMeta, Profile } from "@/types/database";
import { Avatar } from "@/components/Avatar";

interface QuotePostModalProps {
  quotedPost: PostWithMeta;
  currentProfile: Profile;
  onClose: () => void;
  onPostCreated: (post: PostWithMeta) => void;
}

export function QuotePostModal({
  quotedPost,
  currentProfile,
  onClose,
  onPostCreated,
}: QuotePostModalProps) {
  const [content, setContent] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  const remaining = MAX_POST_LENGTH - content.length;
  const quotedAuthorName = quotedPost.is_anonymous
    ? "Confesión anónima"
    : getProfileDisplayName(quotedPost.author);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting || content.length > MAX_POST_LENGTH) return;

    setSubmitting(true);
    setError(null);

    try {
      const supabase = createClient();
      const { data: inserted, error: insertError } = await supabase
        .from("posts")
        .insert({
          user_id: currentProfile.id,
          content: content.trim(),
          quoted_post_id: quotedPost.id,
          is_anonymous: isAnonymous,
        })
        .select("id")
        .single();

      if (insertError || !inserted) {
        console.error("Error al citar en Supabase:", insertError);
        throw new Error(
          insertError?.message
            ? `No se pudo publicar la cita: ${insertError.message}`
            : "No se pudo publicar la cita."
        );
      }

      const hydrated = await fetchHydratedPostById(
        supabase,
        inserted.id,
        currentProfile.id
      );

      if (hydrated) {
        onPostCreated(hydrated);
      }

      fetch("/api/discord-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId: inserted.id }),
      }).catch(() => {});

      triggerPushEvent({ type: "post", postId: inserted.id });

      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Ocurrió un error al citar."
      );
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Citar publicación"
      onClick={() => !submitting && onClose()}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-12 backdrop-blur-sm sm:pt-20"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-[#2f3336] bg-[#0f1419] p-4 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between border-b border-[#2f3336] pb-3">
          <h2 className="text-base font-extrabold text-white">Citar post</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-[#71767b] transition hover:bg-[#16181c] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="flex gap-3">
            {isAnonymous ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-600/20 text-purple-300 ring-1 ring-purple-500/40">
                <VenetianMask className="h-5 w-5" />
              </div>
            ) : (
              <Avatar
                src={currentProfile.avatar_url}
                alt={getProfileDisplayName(currentProfile)}
                size="md"
              />
            )}

            <div className="min-w-0 flex-1">
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                maxLength={MAX_POST_LENGTH}
                rows={3}
                autoFocus
                placeholder="Añade tu comentario sobre este post..."
                className="w-full resize-none bg-transparent text-[16px] text-[#e7e9ea] placeholder:text-[#71767b] focus:outline-none"
              />

              {/* Vista previa del post citado */}
              <div className="mt-2 rounded-2xl border border-[#2f3336] bg-[#16181c]/60 p-3">
                <div className="flex items-center gap-2 text-xs">
                  {quotedPost.is_anonymous ? (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-purple-600/20 text-purple-300">
                      <VenetianMask className="h-3 w-3" />
                    </span>
                  ) : (
                    <Avatar
                      src={quotedPost.author.avatar_url}
                      alt={quotedAuthorName}
                      size="sm"
                      className="h-5 w-5 text-[10px]"
                    />
                  )}
                  <span className="truncate font-bold text-white">
                    {quotedAuthorName}
                  </span>
                  <span className="truncate text-[#71767b]">
                    @{quotedPost.is_anonymous ? "anonimo" : quotedPost.author.username}
                  </span>
                  <span className="text-[#71767b]">·</span>
                  <span className="shrink-0 text-[#71767b]">
                    {formatRelativeTime(quotedPost.created_at)}
                  </span>
                </div>

                {quotedPost.content && (
                  <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap break-words text-sm text-[#e7e9ea]">
                    {quotedPost.content}
                  </p>
                )}

                {quotedPost.image_url && (
                  <p className="mt-1 text-xs text-[#71767b]">
                    [Contiene imagen adjunta]
                  </p>
                )}
              </div>

              {error && (
                <p className="mt-2 text-xs text-rose-400" role="alert">
                  {error}
                </p>
              )}

              <div className="mt-3 flex items-center justify-between border-t border-[#2f3336] pt-3">
                <button
                  type="button"
                  onClick={() => setIsAnonymous((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    isAnonymous
                      ? "bg-purple-500/20 text-purple-300 ring-1 ring-purple-500/40"
                      : "text-[#71767b] hover:bg-[#16181c] hover:text-[#e7e9ea]"
                  }`}
                >
                  <VenetianMask className="h-4 w-4" />
                  <span>{isAnonymous ? "Anónimo" : "Confesión"}</span>
                </button>

                <div className="flex items-center gap-3">
                  <span
                    className={`text-xs tabular-nums ${
                      remaining <= 20 ? "text-amber-400" : "text-[#71767b]"
                    }`}
                  >
                    {remaining}
                  </span>
                  <button
                    type="submit"
                    disabled={submitting || content.length > MAX_POST_LENGTH}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-4 py-1.5 text-sm font-bold text-white transition hover:bg-[#1a8cd8] disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{submitting ? "Publicando..." : "Publicar cita"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
