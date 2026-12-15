"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { triggerPushEvent } from "@/lib/push-client";
import {
  REALMOJI_PRESETS,
  computeLatenessForDate,
  getDailyRealPrompt,
  getTodayDateKey,
} from "@/lib/real-utils";
import {
  REAL_MOMENT_SELECT_FIELDS,
  normalizeRealMomentRow,
  type Profile,
  type RawRealMomentRow,
  type RealMomentReaction,
  type RealMomentWithMeta,
} from "@/types/database";

interface CapturedPhoto {
  blob: Blob;
  previewUrl: string;
}

function captureFrameFromVideo(
  video: HTMLVideoElement,
  mirror: boolean
): Promise<Blob | null> {
  return new Promise((resolve) => {
    const width = video.videoWidth || 1080;
    const height = video.videoHeight || 1440;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      resolve(null);
      return;
    }

    if (mirror) {
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, targetW, targetH);

    canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.85);
  });
}

async function fileToNormalizedJpeg(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      const scale = Math.min(
        1,
        maxDim / Math.max(img.naturalWidth || 1080, img.naturalHeight || 1080)
      );
      const w = Math.max(1, Math.round((img.naturalWidth || 1080) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 1080) * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(objectUrl);
          resolve(blob ?? file);
        },
        "image/jpeg",
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("No se pudo procesar la imagen seleccionada."));
    };
    img.src = objectUrl;
  });
}

interface DualCameraModalProps {
  currentProfile: Profile;
  onClose: () => void;
  onPublished: (moment: RealMomentWithMeta) => void;
}

type CaptureStep = "back" | "front" | "review";

export function DualCameraModal({
  currentProfile,
  onClose,
  onPublished,
}: DualCameraModalProps) {
  const [step, setStep] = useState<CaptureStep>("back");
  const [backPhoto, setBackPhoto] = useState<CapturedPhoto | null>(null);
  const [frontPhoto, setFrontPhoto] = useState<CapturedPhoto | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [startingCamera, setStartingCamera] = useState(true);
  const [frontCountdown, setFrontCountdown] = useState<number | null>(null);

  const [swappedPreview, setSwappedPreview] = useState(false);
  const [pipOffset, setPipOffset] = useState<{ x: number; y: number }>({
    x: 12,
    y: 12,
  });
  const [caption, setCaption] = useState("");
  const [location, setLocation] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const backFileRef = useRef<HTMLInputElement>(null);
  const frontFileRef = useRef<HTMLInputElement>(null);
  const backUrlRef = useRef<string | null>(null);
  const frontUrlRef = useRef<string | null>(null);
  const pipDragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  const stopActiveStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopActiveStream();
      if (backUrlRef.current) URL.revokeObjectURL(backUrlRef.current);
      if (frontUrlRef.current) URL.revokeObjectURL(frontUrlRef.current);
    };
  }, [stopActiveStream]);

  const startCamera = useCallback(
    async (facing: "environment" | "user") => {
      stopActiveStream();
      setCameraError(null);
      setStartingCamera(true);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setStartingCamera(false);
        setCameraError(
          "Tu navegador no permite abrir la cámara aquí. Puedes subir la foto manualmente."
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 1600 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraError(
          facing === "environment"
            ? "No pudimos abrir la cámara trasera. Puedes tomar o subir la foto manualmente."
            : "No pudimos abrir la cámara frontal. Puedes hacer o subir tu selfie manualmente."
        );
      } finally {
        setStartingCamera(false);
      }
    },
    [stopActiveStream]
  );

  useEffect(() => {
    if (step === "back") {
      startCamera("environment");
    } else if (step === "front") {
      startCamera("user");
    } else {
      stopActiveStream();
    }
  }, [startCamera, step, stopActiveStream]);

  const captureFrontPhoto = useCallback(async () => {
    if (!videoRef.current || !streamRef.current) return;
    const blob = await captureFrameFromVideo(videoRef.current, true);
    if (!blob) return;

    if (frontUrlRef.current) URL.revokeObjectURL(frontUrlRef.current);
    const previewUrl = URL.createObjectURL(blob);
    frontUrlRef.current = previewUrl;
    setFrontPhoto({ blob, previewUrl });
    setFrontCountdown(null);
    setStep("review");
  }, []);

  // Auto-disparo rápido de selfie tras capturar la cámara trasera (estilo BeReal)
  useEffect(() => {
    if (step !== "front" || startingCamera || cameraError) {
      setFrontCountdown(null);
      return;
    }

    setFrontCountdown(2);
    const tick1 = setTimeout(() => setFrontCountdown(1), 850);
    const snap = setTimeout(() => {
      captureFrontPhoto();
    }, 1700);

    return () => {
      clearTimeout(tick1);
      clearTimeout(snap);
    };
  }, [cameraError, captureFrontPhoto, startingCamera, step]);

  async function handleCaptureBack() {
    if (!videoRef.current || !streamRef.current) return;
    const blob = await captureFrameFromVideo(videoRef.current, false);
    if (!blob) {
      setError("No se pudo capturar la foto trasera. Inténtalo de nuevo.");
      return;
    }

    if (backUrlRef.current) URL.revokeObjectURL(backUrlRef.current);
    const previewUrl = URL.createObjectURL(blob);
    backUrlRef.current = previewUrl;
    setBackPhoto({ blob, previewUrl });
    setStep("front");
  }

  async function handleFallbackFile(
    event: React.ChangeEvent<HTMLInputElement>,
    target: "back" | "front"
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const blob = await fileToNormalizedJpeg(file);
      const previewUrl = URL.createObjectURL(blob);

      if (target === "back") {
        if (backUrlRef.current) URL.revokeObjectURL(backUrlRef.current);
        backUrlRef.current = previewUrl;
        setBackPhoto({ blob, previewUrl });
        setStep("front");
      } else {
        if (frontUrlRef.current) URL.revokeObjectURL(frontUrlRef.current);
        frontUrlRef.current = previewUrl;
        setFrontPhoto({ blob, previewUrl });
        setStep("review");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo procesar la foto."
      );
    }
  }

  function handleRetake() {
    setError(null);
    setSwappedPreview(false);
    setPipOffset({ x: 12, y: 12 });
    setStep("back");
  }

  function handlePipPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    pipDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: pipOffset.x,
      originY: pipOffset.y,
      moved: false,
    };
  }

  function handlePipPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = pipDragRef.current;
    const container = previewContainerRef.current;
    if (!drag || !container) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      drag.moved = true;
    }

    const rect = container.getBoundingClientRect();
    const pipWidth = Math.min(128, rect.width * 0.34);
    const pipHeight = Math.round(pipWidth * 1.33);
    const maxX = Math.max(8, rect.width - pipWidth - 8);
    const maxY = Math.max(8, rect.height - pipHeight - 8);

    setPipOffset({
      x: Math.min(Math.max(8, drag.originX + dx), maxX),
      y: Math.min(Math.max(8, drag.originY + dy), maxY),
    });
  }

  function handlePipPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const drag = pipDragRef.current;
    if (drag && !drag.moved) {
      setSwappedPreview((prev) => !prev);
    }
    pipDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  async function handlePublishMoment(event: React.FormEvent) {
    event.preventDefault();
    if (!backPhoto || !frontPhoto || publishing) return;

    setPublishing(true);
    setError(null);

    try {
      const supabase = createClient();
      const todayKey = getTodayDateKey();
      const timestamp = Date.now();
      const backPath = `${currentProfile.id}/${todayKey}-back-${timestamp}.jpg`;
      const frontPath = `${currentProfile.id}/${todayKey}-front-${timestamp}.jpg`;

      const [backUpload, frontUpload] = await Promise.all([
        supabase.storage
          .from("real-moments")
          .upload(backPath, backPhoto.blob, {
            contentType: "image/jpeg",
            upsert: true,
          }),
        supabase.storage
          .from("real-moments")
          .upload(frontPath, frontPhoto.blob, {
            contentType: "image/jpeg",
            upsert: true,
          }),
      ]);

      if (backUpload.error || frontUpload.error) {
        throw new Error(
          backUpload.error?.message ||
            frontUpload.error?.message ||
            "No se pudieron subir las fotos a Supabase Storage."
        );
      }

      const backPublicUrl = supabase.storage
        .from("real-moments")
        .getPublicUrl(backPath).data.publicUrl;
      const frontPublicUrl = supabase.storage
        .from("real-moments")
        .getPublicUrl(frontPath).data.publicUrl;

      const lateness = computeLatenessForDate(todayKey);
      const promptText = getDailyRealPrompt(todayKey);

      const { data: saved, error: upsertError } = await supabase
        .from("real_moments")
        .upsert(
          {
            user_id: currentProfile.id,
            moment_date: todayKey,
            prompt_text: promptText,
            back_image_url: backPublicUrl,
            front_image_url: frontPublicUrl,
            caption: caption.trim(),
            location: location.trim(),
            is_late: lateness.isLate,
            late_minutes: lateness.lateMinutes,
          },
          { onConflict: "user_id,moment_date" }
        )
        .select(REAL_MOMENT_SELECT_FIELDS)
        .single();

      if (upsertError || !saved) {
        throw new Error(
          upsertError?.message ?? "No se pudo guardar tu momento de hoy."
        );
      }

      const normalizedMoment = normalizeRealMomentRow(
        saved as unknown as RawRealMomentRow
      );
      triggerPushEvent({ type: "real_moment", momentId: normalizedMoment.id });
      onPublished(normalizedMoment);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error al publicar tu momento."
      );
    } finally {
      setPublishing(false);
    }
  }

  const mainPreviewSrc = swappedPreview
    ? frontPhoto?.previewUrl
    : backPhoto?.previewUrl;
  const pipPreviewSrc = swappedPreview
    ? backPhoto?.previewUrl
    : frontPhoto?.previewUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Capturar Tuiter Real"
      data-theme-lock="dark"
      className="fixed inset-0 z-50 flex flex-col bg-[#000000] text-white md:items-center md:justify-center md:bg-black/85 md:p-4 md:backdrop-blur-md"
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#000000] md:h-auto md:max-h-[92vh] md:max-w-md md:rounded-3xl md:border md:border-[#2f3336]">
        {/* Barra superior del modal */}
        <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 md:pt-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar cámara"
            className="touch-manipulation rounded-full p-1.5 text-[#71767b] transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="text-center">
            <p className="text-sm font-extrabold tracking-tight text-white">
              Tuiter Real.
            </p>
            <p className="text-[11px] text-[#71767b]">
              {step === "back"
                ? "1/2 · Cámara trasera"
                : step === "front"
                  ? "2/2 · Ahora tu selfie"
                  : "Vista previa dual"}
            </p>
          </div>

          {step === "review" ? (
            <button
              type="button"
              onClick={handleRetake}
              className="touch-manipulation inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#e7e9ea] hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Repetir
            </button>
          ) : (
            <div className="w-12" />
          )}
        </div>

        <input
          ref={backFileRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => handleFallbackFile(e, "back")}
          className="hidden"
        />
        <input
          ref={frontFileRef}
          type="file"
          accept="image/*"
          capture="user"
          onChange={(e) => handleFallbackFile(e, "front")}
          className="hidden"
        />

        {error && (
          <div className="border-b border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Paso 1 y 2: visor de cámara */}
        {step !== "review" ? (
          <div className="flex flex-1 flex-col justify-between p-4">
            <div className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-3xl border border-zinc-800 bg-[#0a0c10]">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`h-full w-full object-cover ${
                  step === "front" ? "-scale-x-100" : ""
                } ${cameraError ? "hidden" : "block"}`}
              />

              {startingCamera && !cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-xs text-[#8b98a5]">
                  <Loader2 className="h-6 w-6 animate-spin text-white" />
                  <span>Activando cámara...</span>
                </div>
              )}

              {step === "front" && frontCountdown !== null && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/25">
                  <span className="rounded-full bg-black/75 px-3 py-1 text-xs font-bold text-white">
                    ¡Sonríe! Capturando selfie en...
                  </span>
                  <span className="mt-2 text-6xl font-black text-white drop-shadow">
                    {frontCountdown}
                  </span>
                </div>
              )}

              {cameraError && (
                <div className="flex flex-col items-center justify-center px-6 text-center">
                  <Camera className="mb-3 h-10 w-10 text-[#71767b]" />
                  <p className="text-sm font-semibold text-white">
                    Cámara no disponible directamente
                  </p>
                  <p className="mt-1 mb-4 text-xs text-[#71767b]">
                    {cameraError}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      step === "back"
                        ? backFileRef.current?.click()
                        : frontFileRef.current?.click()
                    }
                    className="touch-manipulation inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-black transition hover:bg-zinc-200"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>
                      {step === "back"
                        ? "Elegir o hacer foto principal"
                        : "Elegir o hacer selfie"}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Controles inferiores de disparo */}
            <div className="mt-4 flex items-center justify-between px-2 pb-[env(safe-area-inset-bottom)]">
              <button
                type="button"
                onClick={() =>
                  step === "back"
                    ? backFileRef.current?.click()
                    : frontFileRef.current?.click()
                }
                className="touch-manipulation inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-[#16181c] px-3.5 py-2 text-xs font-semibold text-[#e7e9ea] hover:bg-zinc-900"
              >
                <ImagePlus className="h-4 w-4" />
                <span>Subir</span>
              </button>

              <button
                type="button"
                disabled={startingCamera || Boolean(cameraError)}
                onClick={step === "back" ? handleCaptureBack : captureFrontPhoto}
                aria-label="Hacer foto"
                className="touch-manipulation flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-white/15 transition active:scale-95 disabled:opacity-40"
              >
                <span className="h-12 w-12 rounded-full bg-white" />
              </button>

              <button
                type="button"
                onClick={() =>
                  startCamera(step === "back" ? "environment" : "user")
                }
                aria-label="Reintentar cámara"
                className="touch-manipulation inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-[#16181c] px-3.5 py-2 text-xs font-semibold text-[#e7e9ea] hover:bg-zinc-900"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Reintentar</span>
              </button>
            </div>
          </div>
        ) : (
          /* Paso 3: preview dual interactiva + pie + ubicación */
          <form
            onSubmit={handlePublishMoment}
            className="flex flex-1 flex-col justify-between overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
          >
            <div
              ref={previewContainerRef}
              className="relative aspect-[3/4] w-full overflow-hidden rounded-3xl border border-zinc-800 bg-[#0a0c10]"
            >
              {mainPreviewSrc && (
                <img
                  src={mainPreviewSrc}
                  alt="Foto principal"
                  className="h-full w-full object-cover"
                />
              )}

              {pipPreviewSrc && (
                <div
                  onPointerDown={handlePipPointerDown}
                  onPointerMove={handlePipPointerMove}
                  onPointerUp={handlePipPointerUp}
                  style={{ left: pipOffset.x, top: pipOffset.y }}
                  title="Toca para intercambiar o arrastra para mover"
                  className="touch-none absolute z-10 aspect-[3/4] w-[32%] max-w-[128px] cursor-grab overflow-hidden rounded-2xl border-2 border-black shadow-2xl active:cursor-grabbing"
                >
                  <img
                    src={pipPreviewSrc}
                    alt="Foto selfie"
                    draggable={false}
                    className="h-full w-full select-none object-cover"
                  />
                </div>
              )}

              <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-medium text-white/90 backdrop-blur-sm">
                Toca o arrastra la mini foto
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={140}
                placeholder="Añade un pie de foto corto (opcional)..."
                className="w-full rounded-2xl border border-zinc-800 bg-[#16181c] px-3.5 py-2.5 text-sm text-white placeholder:text-[#71767b] focus:border-white/40 focus:outline-none"
              />

              <div className="relative flex items-center">
                <MapPin className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#71767b]" />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={60}
                  placeholder="Ubicación opcional (ej: Madrid, Mi cuarto...)"
                  className="w-full rounded-2xl border border-zinc-800 bg-[#16181c] py-2.5 pr-3.5 pl-9 text-sm text-white placeholder:text-[#71767b] focus:border-white/40 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={publishing}
                className="touch-manipulation flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-sm font-extrabold text-black transition hover:bg-zinc-200 disabled:opacity-50"
              >
                {publishing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  {publishing ? "Subiendo momento..." : "Enviar Tuiter Real"}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface RealMojiCaptureModalProps {
  momentId: string;
  currentProfile: Profile;
  onClose: () => void;
  onSaved: (reaction: RealMomentReaction) => void;
}

export function RealMojiCaptureModal({
  momentId,
  currentProfile,
  onClose,
  onSaved,
}: RealMojiCaptureModalProps) {
  const [selectedEmoji, setSelectedEmoji] = useState<string>("⚡");
  const [selfie, setSelfie] = useState<CapturedPhoto | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function initFrontCamera() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setCameraError("Usa el botón de subir selfie si no hay cámara.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "user" }, width: { ideal: 640 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            "No pudimos abrir la cámara frontal. Puedes subir una foto o enviar solo el emoji."
          );
        }
      }
    }

    initFrontCamera();

    return () => {
      cancelled = true;
      stopStream();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, [stopStream]);

  async function handleSnapSelfie() {
    if (!videoRef.current || !streamRef.current) return;
    const blob = await captureFrameFromVideo(videoRef.current, true);
    if (!blob) return;

    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const previewUrl = URL.createObjectURL(blob);
    previewUrlRef.current = previewUrl;
    setSelfie({ blob, previewUrl });
    stopStream();
  }

  async function handleFileSelfie(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const blob = await fileToNormalizedJpeg(file);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const previewUrl = URL.createObjectURL(blob);
      previewUrlRef.current = previewUrl;
      setSelfie({ blob, previewUrl });
      stopStream();
    } catch {
      setError("No se pudo procesar la foto.");
    }
  }

  async function handleSubmit() {
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const supabase = createClient();
      let realmojiUrl: string | null = null;

      if (selfie) {
        const path = `${currentProfile.id}/realmoji-${momentId}-${Date.now()}.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from("real-moments")
          .upload(path, selfie.blob, {
            contentType: "image/jpeg",
            upsert: true,
          });

        if (uploadErr) {
          throw new Error(uploadErr.message);
        }
        realmojiUrl = supabase.storage
          .from("real-moments")
          .getPublicUrl(path).data.publicUrl;
      }

      const { data, error: upsertErr } = await supabase
        .from("real_moment_reactions")
        .upsert(
          {
            moment_id: momentId,
            user_id: currentProfile.id,
            emoji: selectedEmoji,
            realmoji_url: realmojiUrl,
          },
          { onConflict: "moment_id,user_id" }
        )
        .select("id, moment_id, user_id, emoji, realmoji_url, created_at")
        .single();

      if (upsertErr || !data) {
        throw new Error(upsertErr?.message ?? "No se pudo guardar el RealMoji.");
      }

      onSaved({
        id: String(data.id),
        moment_id: String(data.moment_id),
        user_id: String(data.user_id),
        emoji: String(data.emoji),
        realmoji_url:
          typeof data.realmoji_url === "string" ? data.realmoji_url : null,
        created_at: String(data.created_at),
        user: currentProfile,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo enviar el RealMoji."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crear RealMoji"
      data-theme-lock="dark"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-sm rounded-3xl border border-[#2f3336] bg-[#0a0c10] p-5 text-white shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold">Enviar RealMoji</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full p-1 text-[#71767b] hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[#71767b]">
          Elige un emoji y hazte un selfie rápido para reaccionar al momento.
        </p>

        {/* Visor circular estilo RealMoji */}
        <div className="relative mx-auto mt-4 h-44 w-44 overflow-hidden rounded-full border-2 border-white/25 bg-[#16181c]">
          {selfie ? (
            <img
              src={selfie.previewUrl}
              alt="Selfie RealMoji"
              className="h-full w-full object-cover"
            />
          ) : cameraError ? (
            <div className="flex h-full flex-col items-center justify-center px-4 text-center text-[11px] text-[#71767b]">
              <Camera className="mb-1.5 h-6 w-6" />
              <span>{cameraError}</span>
            </div>
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full -scale-x-100 object-cover"
            />
          )}

          <span className="absolute right-2 bottom-2 flex h-9 w-9 items-center justify-center rounded-full border border-black bg-[#16181c] text-lg shadow">
            {selectedEmoji}
          </span>
        </div>

        {/* Selector de emoji */}
        <div className="mt-4 flex justify-center gap-2">
          {REALMOJI_PRESETS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setSelectedEmoji(emoji)}
              className={`flex h-9 w-9 items-center justify-center rounded-full text-lg transition ${
                selectedEmoji === emoji
                  ? "scale-110 bg-white/20 ring-2 ring-white"
                  : "bg-[#16181c] hover:bg-white/10"
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="user"
          onChange={handleFileSelfie}
          className="hidden"
        />

        {error && (
          <p className="mt-3 text-center text-xs text-rose-400">{error}</p>
        )}

        <div className="mt-4 flex items-center gap-2">
          {!selfie && !cameraError && (
            <button
              type="button"
              onClick={handleSnapSelfie}
              className="touch-manipulation flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white py-2.5 text-xs font-extrabold text-black hover:bg-zinc-200"
            >
              <Camera className="h-4 w-4" />
              Capturar selfie
            </button>
          )}

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="touch-manipulation inline-flex items-center justify-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-zinc-900"
          >
            <ImagePlus className="h-4 w-4" />
            <span>{selfie ? "Cambiar" : "Subir"}</span>
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="touch-manipulation inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1d9bf0] py-2.5 text-xs font-extrabold text-white hover:bg-[#1a8cd8] disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>{selfie ? "Enviar RealMoji" : `Enviar ${selectedEmoji}`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
