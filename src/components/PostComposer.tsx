"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, VenetianMask, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { triggerPushEvent } from "@/lib/push-client";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_POST_LENGTH,
  getProfileDisplayName,
} from "@/lib/utils";
import {
  POST_SELECT_FIELDS,
  normalizePostRow,
  type PostWithMeta,
  type Profile,
  type RawPostRow,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";

interface PostComposerProps {
  currentProfile: Profile;
  onPostCreated?: (post: PostWithMeta) => void;
}

export function PostComposer({
  currentProfile,
  onPostCreated,
}: PostComposerProps) {
  const [content, setContent] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (imagePreview) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  const remaining = MAX_POST_LENGTH - content.length;
  const progress = Math.min(content.length / MAX_POST_LENGTH, 1);
  const canSubmit =
    !submitting &&
    (content.trim().length > 0 || imageFile !== null) &&
    content.length <= MAX_POST_LENGTH;

  function handleSelectImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (
      !ALLOWED_IMAGE_TYPES.includes(
        file.type as (typeof ALLOWED_IMAGE_TYPES)[number]
      )
    ) {
      setError("Formato no soportado. Usa JPG, PNG, WebP o GIF.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setError("La imagen supera el límite máximo de 5 MB.");
      event.target.value = "";
      return;
    }

    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }

    setError(null);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  }

  function clearImage() {
    if (imagePreview) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError(null);

    try {
      const supabase = createClient();
      let uploadedImageUrl: string | null = null;

      if (imageFile) {
        const safeName = imageFile.name
          .toLowerCase()
          .replace(/[^a-z0-9.\-_]/g, "-");
        const storagePath = `${currentProfile.id}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("post-images")
          .upload(storagePath, imageFile, {
            contentType: imageFile.type,
            upsert: false,
          });

        if (uploadError) {
          throw new Error(
            "No se pudo subir la imagen. Revisa los permisos del bucket en Supabase."
          );
        }

        const { data: publicUrlData } = supabase.storage
          .from("post-images")
          .getPublicUrl(storagePath);

        uploadedImageUrl = publicUrlData.publicUrl;
      }

      const { data: inserted, error: insertError } = await supabase
        .from("posts")
        .insert({
          user_id: currentProfile.id,
          content: content.trim(),
          image_url: uploadedImageUrl,
          is_anonymous: isAnonymous,
        })
        .select(POST_SELECT_FIELDS)
        .single();

      if (insertError || !inserted) {
        console.error("Error al publicar en Supabase:", insertError);
        throw new Error(
          insertError?.message
            ? `No se pudo publicar el mensaje: ${insertError.message}`
            : "No se pudo publicar el mensaje. Inténtalo de nuevo."
        );
      }

      const createdPost = normalizePostRow(
        inserted as unknown as RawPostRow,
        currentProfile.id
      );
      onPostCreated?.(createdPost);

      setContent("");
      setIsAnonymous(false);
      clearImage();

      fetch("/api/discord-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId: createdPost.id }),
      }).catch(() => {});

      triggerPushEvent({ type: "post", postId: createdPost.id });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Ocurrió un error al publicar."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const circleRadius = 10;
  const circumference = 2 * Math.PI * circleRadius;
  const strokeDashoffset = circumference * (1 - progress);
  const ringColor =
    remaining <= 0
      ? "stroke-rose-500"
      : remaining <= 20
        ? "stroke-amber-400"
        : "stroke-[#1d9bf0]";

  return (
    <form
      onSubmit={handleSubmit}
      className="border-b border-zinc-800/80 px-4 py-3.5 md:border-[#2f3336]"
    >
      {isAnonymous && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-xs text-purple-200">
          <span className="flex items-center gap-2">
            <VenetianMask className="h-4 w-4 shrink-0 text-purple-300" />
            Modo confesión activo · Se publicará sin tu nombre ni tu foto.
          </span>
          <button
            type="button"
            onClick={() => setIsAnonymous(false)}
            className="font-semibold text-purple-300 hover:underline"
          >
            Quitar
          </button>
        </div>
      )}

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
            placeholder={
              isAnonymous
                ? "Suelta tu confesión o indirecta de forma anónima..."
                : "¿Qué está pasando en el servidor?"
            }
            aria-label="Escribe una publicación"
            className="w-full resize-none bg-transparent text-[17px] leading-relaxed text-[#e7e9ea] placeholder:text-[#71767b] focus:outline-none"
          />

          {imagePreview && (
            <div className="relative mt-2 overflow-hidden rounded-2xl border border-[#2f3336] bg-[#16181c]">
              <img
                src={imagePreview}
                alt="Vista previa de imagen"
                className="max-h-80 w-full object-cover"
              />
              <button
                type="button"
                onClick={clearImage}
                aria-label="Quitar imagen"
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur-sm transition hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {error && (
            <p className="mt-2 text-xs text-rose-400" role="alert">
              {error}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#2f3336]/70 pt-3">
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept={ALLOWED_IMAGE_TYPES.join(",")}
                onChange={handleSelectImage}
                className="hidden"
                id="post-image-input"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={submitting}
                title="Adjuntar imagen (máx. 5 MB)"
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[#1d9bf0] transition hover:bg-[#1d9bf0]/10 disabled:opacity-50"
              >
                <ImagePlus className="h-5 w-5" />
                <span className="text-xs font-medium">Imagen</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAnonymous((prev) => !prev)}
                disabled={submitting}
                title="Publicar sin mostrar tu nombre ni avatar"
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                  isAnonymous
                    ? "bg-purple-500/20 text-purple-300 ring-1 ring-purple-500/40"
                    : "text-[#71767b] hover:bg-[#16181c] hover:text-[#e7e9ea]"
                }`}
              >
                <VenetianMask className="h-4 w-4" />
                <span>Confesión</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div
                className="flex items-center gap-1.5"
                title={`${remaining} caracteres restantes`}
              >
                <svg className="h-6 w-6 -rotate-90" viewBox="0 0 24 24">
                  <circle
                    cx="12"
                    cy="12"
                    r={circleRadius}
                    fill="none"
                    stroke="#2f3336"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="12"
                    cy="12"
                    r={circleRadius}
                    fill="none"
                    className={`${ringColor} transition-all duration-150`}
                    strokeWidth="2.5"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                  />
                </svg>
                <span
                  className={`min-w-[2ch] text-right text-xs tabular-nums ${
                    remaining <= 0
                      ? "font-bold text-rose-500"
                      : remaining <= 20
                        ? "font-semibold text-amber-400"
                        : "text-[#71767b]"
                  }`}
                >
                  {remaining}
                </span>
              </div>

              <button
                type="submit"
                disabled={!canSubmit}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  isAnonymous
                    ? "bg-purple-600 hover:bg-purple-500"
                    : "bg-[#1d9bf0] hover:bg-[#1a8cd8]"
                }`}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {submitting
                    ? "Publicando..."
                    : isAnonymous
                      ? "Confesar"
                      : "Publicar"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
