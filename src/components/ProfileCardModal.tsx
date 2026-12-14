"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Gamepad2,
  HeartHandshake,
  IdCard,
  ImagePlus,
  Loader2,
  Music,
  Pencil,
  Quote,
  Sparkles,
  Utensils,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_PROFILE_CARD_IMAGES,
  extractStoragePath,
  getProfileDisplayName,
} from "@/lib/utils";
import {
  PROFILE_CARD_SELECT_FIELDS,
  normalizeProfileCardRow,
  type Profile,
  type ProfileCardData,
  type RawProfileCardRow,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";

interface ProfileCardModalProps {
  profile: Profile;
  card: ProfileCardData | null;
  isOwner: boolean;
  onClose: () => void;
  onSaved: (updated: ProfileCardData) => void;
}

export function ProfileCardModal({
  profile,
  card,
  isOwner,
  onClose,
  onSaved,
}: ProfileCardModalProps) {
  const [editing, setEditing] = useState(false);
  const [favoriteSong, setFavoriteSong] = useState(card?.favorite_song ?? "");
  const [favoriteFood, setFavoriteFood] = useState(card?.favorite_food ?? "");
  const [favoriteMedia, setFavoriteMedia] = useState(card?.favorite_media ?? "");
  const [funFact, setFunFact] = useState(card?.fun_fact ?? "");
  const [likesFreeform, setLikesFreeform] = useState(card?.likes_freeform ?? "");
  const [images, setImages] = useState<string[]>(card?.images ?? []);
  const [removedUrls, setRemovedUrls] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFavoriteSong(card?.favorite_song ?? "");
    setFavoriteFood(card?.favorite_food ?? "");
    setFavoriteMedia(card?.favorite_media ?? "");
    setFunFact(card?.fun_fact ?? "");
    setLikesFreeform(card?.likes_freeform ?? "");
    setImages(card?.images ?? []);
    setRemovedUrls([]);
  }, [card]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving && !uploadingImage) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving, uploadingImage]);

  const displayName = getProfileDisplayName(profile);
  const hasMood = Boolean(profile.mood_emoji) || Boolean(profile.mood_text);

  const hasAnyContent =
    Boolean(card?.favorite_song) ||
    Boolean(card?.favorite_food) ||
    Boolean(card?.favorite_media) ||
    Boolean(card?.fun_fact) ||
    Boolean(card?.likes_freeform) ||
    (card?.images.length ?? 0) > 0;

  async function handleImageUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !isOwner) return;

    if (images.length >= MAX_PROFILE_CARD_IMAGES) {
      setError(`Máximo ${MAX_PROFILE_CARD_IMAGES} imágenes en tu tarjeta.`);
      return;
    }

    if (
      !ALLOWED_IMAGE_TYPES.includes(
        file.type as (typeof ALLOWED_IMAGE_TYPES)[number]
      )
    ) {
      setError("Formato no soportado. Usa JPG, PNG, WebP o GIF.");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setError("La imagen supera el límite de 5 MB.");
      return;
    }

    setUploadingImage(true);
    setError(null);

    try {
      const supabase = createClient();
      const safeName = file.name.toLowerCase().replace(/[^a-z0-9.\-_]/g, "-");
      const storagePath = `${profile.id}/profile-card-${Date.now()}-${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("post-images")
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) {
        throw new Error("No se pudo subir la imagen a Storage.");
      }

      const { data: publicUrlData } = supabase.storage
        .from("post-images")
        .getPublicUrl(storagePath);

      setImages((prev) => [...prev, publicUrlData.publicUrl]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al subir la imagen."
      );
    } finally {
      setUploadingImage(false);
    }
  }

  function handleRemoveImage(urlToRemove: string) {
    setImages((prev) => prev.filter((url) => url !== urlToRemove));
    setRemovedUrls((prev) => [...prev, urlToRemove]);
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!isOwner || saving) return;

    setSaving(true);
    setError(null);

    try {
      const supabase = createClient();
      const payload = {
        profile_id: profile.id,
        favorite_song: favoriteSong.trim(),
        favorite_food: favoriteFood.trim(),
        favorite_media: favoriteMedia.trim(),
        fun_fact: funFact.trim(),
        likes_freeform: likesFreeform.trim(),
        images: images.slice(0, MAX_PROFILE_CARD_IMAGES),
        updated_at: new Date().toISOString(),
      };

      const { data, error: upsertError } = await supabase
        .from("profile_cards")
        .upsert(payload, { onConflict: "profile_id" })
        .select(PROFILE_CARD_SELECT_FIELDS)
        .single();

      if (upsertError || !data) {
        throw new Error(
          upsertError?.message
            ? `No se pudo guardar la tarjeta: ${upsertError.message}`
            : "No se pudo guardar la tarjeta."
        );
      }

      const pathsToRemove = removedUrls
        .map((url) => extractStoragePath(url))
        .filter((p): p is string => Boolean(p));

      if (pathsToRemove.length > 0) {
        await supabase.storage.from("post-images").remove(pathsToRemove);
      }

      const normalized = normalizeProfileCardRow(
        data as unknown as RawProfileCardRow
      );
      onSaved(normalized);
      setRemovedUrls([]);
      setEditing(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al guardar la tarjeta."
      );
    } finally {
      setSaving(false);
    }
  }

  function handleCancelEdit() {
    setFavoriteSong(card?.favorite_song ?? "");
    setFavoriteFood(card?.favorite_food ?? "");
    setFavoriteMedia(card?.favorite_media ?? "");
    setFunFact(card?.fun_fact ?? "");
    setLikesFreeform(card?.likes_freeform ?? "");
    setImages(card?.images ?? []);
    setRemovedUrls([]);
    setError(null);
    setEditing(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Tarjeta de perfil de ${displayName}`}
      onClick={() => !saving && !uploadingImage && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 py-6 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#2f3336] bg-[#000000] shadow-2xl"
      >
        {/* Cabecera modal */}
        <div className="flex items-center justify-between border-b border-[#2f3336] px-4 py-3">
          <div className="flex items-center gap-2">
            <IdCard className="h-5 w-5 text-[#1d9bf0]" />
            <h2 className="text-base font-extrabold text-white">
              Tarjeta de perfil
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {isOwner && !editing && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-3 py-1 text-xs font-bold text-white transition hover:border-[#1d9bf0]/50 hover:text-[#1d9bf0]"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar tarjeta</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={saving || uploadingImage}
              aria-label="Cerrar tarjeta"
              className="rounded-full p-1.5 text-[#71767b] transition hover:bg-[#16181c] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Contenido scrollable */}
        <div className="overflow-y-auto p-4 sm:p-5">
          {/* Resumen usuario */}
          <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[#2f3336] bg-gradient-to-r from-[#0b192c]/80 via-[#16181c] to-[#16181c] p-3.5">
            <Avatar src={profile.avatar_url} alt={displayName} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-base font-extrabold text-white">
                  {displayName}
                </p>
                {hasMood && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#1d9bf0]/30 bg-[#1d9bf0]/10 px-2 py-0.5 text-[11px] text-[#e7e9ea]">
                    {profile.mood_emoji && <span>{profile.mood_emoji}</span>}
                    {profile.mood_text && <span>{profile.mood_text}</span>}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#71767b]">@{profile.username}</p>
            </div>
          </div>

          {editing ? (
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Music className="h-3.5 w-3.5 text-[#1d9bf0]" />
                  Canción / artista favorito
                </label>
                <input
                  type="text"
                  value={favoriteSong}
                  onChange={(e) => setFavoriteSong(e.target.value)}
                  maxLength={120}
                  placeholder="Ej: Bad Bunny, Daft Punk - Instant Crush..."
                  className="w-full rounded-xl border border-[#2f3336] bg-[#16181c] px-3 py-2 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Utensils className="h-3.5 w-3.5 text-amber-400" />
                  Comida o bebida favorita
                </label>
                <input
                  type="text"
                  value={favoriteFood}
                  onChange={(e) => setFavoriteFood(e.target.value)}
                  maxLength={120}
                  placeholder="Ej: Ramen picante, té matcha frío..."
                  className="w-full rounded-xl border border-[#2f3336] bg-[#16181c] px-3 py-2 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Gamepad2 className="h-3.5 w-3.5 text-emerald-400" />
                  Juego / serie / peli favorita
                </label>
                <input
                  type="text"
                  value={favoriteMedia}
                  onChange={(e) => setFavoriteMedia(e.target.value)}
                  maxLength={120}
                  placeholder="Ej: Elden Ring, Breaking Bad, Interstellar..."
                  className="w-full rounded-xl border border-[#2f3336] bg-[#16181c] px-3 py-2 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Quote className="h-3.5 w-3.5 text-purple-400" />
                  Frase o dato curioso
                </label>
                <textarea
                  value={funFact}
                  onChange={(e) => setFunFact(e.target.value)}
                  maxLength={200}
                  rows={2}
                  placeholder="Algo random tuyo o una frase mítica del grupo..."
                  className="w-full resize-none rounded-xl border border-[#2f3336] bg-[#16181c] px-3 py-2 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-white">
                  <HeartHandshake className="h-3.5 w-3.5 text-rose-400" />
                  Gustos / cosas que me flipan
                </label>
                <textarea
                  value={likesFreeform}
                  onChange={(e) => setLikesFreeform(e.target.value)}
                  maxLength={400}
                  rows={3}
                  placeholder="Cuenta libremente tus hobbies, manías, gustos musicales, planes..."
                  className="w-full resize-none rounded-xl border border-[#2f3336] bg-[#16181c] px-3 py-2 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                />
              </div>

              {/* Imágenes adjuntas (hasta 3) */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Fotos / imágenes ({images.length}/{MAX_PROFILE_CARD_IMAGES})
                  </span>
                  {images.length < MAX_PROFILE_CARD_IMAGES && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept={ALLOWED_IMAGE_TYPES.join(",")}
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingImage || saving}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] px-3 py-1 text-xs font-semibold text-[#1d9bf0] transition hover:bg-[#1d9bf0]/10 disabled:opacity-50"
                      >
                        {uploadingImage ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ImagePlus className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {uploadingImage ? "Subiendo..." : "Añadir imagen"}
                        </span>
                      </button>
                    </>
                  )}
                </div>

                {images.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {images.map((url) => (
                      <div
                        key={url}
                        className="relative aspect-square overflow-hidden rounded-xl border border-[#2f3336] bg-[#16181c]"
                      >
                        <img
                          src={url}
                          alt="Imagen de tarjeta"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(url)}
                          aria-label="Quitar imagen"
                          className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/80 text-white hover:bg-rose-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {error && (
                <p className="text-xs text-rose-400" role="alert">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[#2f3336] pt-3">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={saving || uploadingImage}
                  className="rounded-full px-4 py-1.5 text-xs font-semibold text-[#e7e9ea] hover:bg-[#16181c]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#1a8cd8] disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>{saving ? "Guardando..." : "Guardar tarjeta"}</span>
                </button>
              </div>
            </form>
          ) : !hasAnyContent ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#2f3336] bg-[#16181c]/40 px-6 py-12 text-center">
              <Sparkles className="mb-2 h-7 w-7 text-[#1d9bf0]" />
              <p className="text-sm font-bold text-white">
                {isOwner
                  ? "Aún no has personalizado tu tarjeta"
                  : `${displayName} aún no ha rellenado su tarjeta`}
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#71767b]">
                {isOwner
                  ? "Añade tu música, comida, juegos o fotos favoritas para que el grupo te conozca mejor."
                  : "Cuando complete sus gustos y fotos aparecerán aquí."}
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1a8cd8]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Personalizar tarjeta</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {card?.favorite_song && (
                  <div className="rounded-2xl border border-[#2f3336] bg-[#16181c]/70 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#1d9bf0]">
                      <Music className="h-3.5 w-3.5" />
                      Música favorita
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#e7e9ea]">
                      {card.favorite_song}
                    </p>
                  </div>
                )}

                {card?.favorite_food && (
                  <div className="rounded-2xl border border-[#2f3336] bg-[#16181c]/70 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-400">
                      <Utensils className="h-3.5 w-3.5" />
                      Comida / bebida
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#e7e9ea]">
                      {card.favorite_food}
                    </p>
                  </div>
                )}

                {card?.favorite_media && (
                  <div className="rounded-2xl border border-[#2f3336] bg-[#16181c]/70 p-3 sm:col-span-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-400">
                      <Gamepad2 className="h-3.5 w-3.5" />
                      Juego / serie / peli
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#e7e9ea]">
                      {card.favorite_media}
                    </p>
                  </div>
                )}
              </div>

              {card?.fun_fact && (
                <div className="rounded-2xl border border-purple-500/25 bg-purple-500/5 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-purple-300">
                    <Quote className="h-3.5 w-3.5" />
                    Frase o dato curioso
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm italic text-[#e7e9ea]">
                    “{card.fun_fact}”
                  </p>
                </div>
              )}

              {card?.likes_freeform && (
                <div className="rounded-2xl border border-[#2f3336] bg-[#16181c]/70 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-rose-400">
                    <HeartHandshake className="h-3.5 w-3.5" />
                    Cosas que me flipan
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#e7e9ea]">
                    {card.likes_freeform}
                  </p>
                </div>
              )}

              {(card?.images.length ?? 0) > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#71767b]">
                    Galería
                  </p>
                  <div
                    className={`grid gap-2 ${
                      card!.images.length === 1
                        ? "grid-cols-1"
                        : card!.images.length === 2
                          ? "grid-cols-2"
                          : "grid-cols-3"
                    }`}
                  >
                    {card!.images.map((url) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group overflow-hidden rounded-2xl border border-[#2f3336] bg-[#16181c]"
                      >
                        <img
                          src={url}
                          alt={`Foto de ${displayName}`}
                          loading="lazy"
                          className="h-44 w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
