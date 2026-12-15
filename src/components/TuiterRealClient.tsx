"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  EyeOff,
  Loader2,
  MapPin,
  MessageCircle,
  Send,
  SmilePlus,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  REALMOJI_PRESETS,
  computeLatenessForDate,
  formatLateLabel,
  formatMomentTime,
  formatMonthYearTitle,
  getDailyRealPrompt,
  getMonthCalendarCells,
  getTodayDateKey,
} from "@/lib/real-utils";
import { getProfileDisplayName } from "@/lib/utils";
import {
  REAL_MOMENT_COMMENT_SELECT_FIELDS,
  REAL_MOMENT_SELECT_FIELDS,
  normalizeRealMomentCommentRow,
  normalizeRealMomentRow,
  type Profile,
  type RawRealMomentCommentRow,
  type RawRealMomentRow,
  type RealMomentReaction,
  type RealMomentWithMeta,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import {
  DualCameraModal,
  RealMojiCaptureModal,
} from "@/components/RealCameraModal";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

type RealTab = "today" | "memories";

interface TuiterRealClientProps {
  initialTodayMoments: RealMomentWithMeta[];
  initialMyMemories: RealMomentWithMeta[];
  todayDateKey: string;
  currentProfile: Profile | null;
}

interface RealMomentCardProps {
  moment: RealMomentWithMeta;
  isLocked: boolean;
  currentProfile: Profile | null;
  onUnlockClick: () => void;
  onOpenRealMoji: (momentId: string) => void;
  onQuickReaction: (momentId: string, emoji: string) => Promise<void>;
  onAddComment: (momentId: string, content: string) => Promise<boolean>;
  onDeleteComment: (momentId: string, commentId: string) => Promise<void>;
  onDeleteMoment: (momentId: string) => Promise<void>;
}

function RealMomentCard({
  moment,
  isLocked,
  currentProfile,
  onUnlockClick,
  onOpenRealMoji,
  onQuickReaction,
  onAddComment,
  onDeleteComment,
  onDeleteMoment,
}: RealMomentCardProps) {
  const [swapped, setSwapped] = useState(false);
  const [pipOffset, setPipOffset] = useState<{ x: number; y: number }>({
    x: 12,
    y: 12,
  });
  const [commentText, setCommentText] = useState("");
  const [sendingComment, setSendingComment] = useState(false);
  const [showAllComments, setShowAllComments] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const authorName = getProfileDisplayName(moment.author);
  const isOwner = currentProfile?.id === moment.user_id;
  const mainImage = swapped ? moment.front_image_url : moment.back_image_url;
  const pipImage = swapped ? moment.back_image_url : moment.front_image_url;

  const myReaction = currentProfile
    ? moment.reactions.find((r) => r.user_id === currentProfile.id)
    : undefined;

  function handlePipPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (isLocked) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: pipOffset.x,
      originY: pipOffset.y,
      moved: false,
    };
  }

  function handlePipPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const container = containerRef.current;
    if (!drag || !container || isLocked) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      drag.moved = true;
    }

    const rect = container.getBoundingClientRect();
    const pipW = Math.min(130, rect.width * 0.32);
    const pipH = Math.round(pipW * 1.33);
    const maxX = Math.max(8, rect.width - pipW - 8);
    const maxY = Math.max(8, rect.height - pipH - 8);

    setPipOffset({
      x: Math.min(Math.max(8, drag.originX + dx), maxX),
      y: Math.min(Math.max(8, drag.originY + dy), maxY),
    });
  }

  function handlePipPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (drag && !drag.moved && !isLocked) {
      setSwapped((prev) => !prev);
    }
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  async function handleSubmitComment(event: React.FormEvent) {
    event.preventDefault();
    if (!currentProfile || !commentText.trim() || sendingComment) return;
    setSendingComment(true);
    const ok = await onAddComment(moment.id, commentText.trim());
    setSendingComment(false);
    if (ok) {
      setCommentText("");
      setShowAllComments(true);
    }
  }

  const visibleComments = showAllComments
    ? moment.comments
    : moment.comments.slice(-2);

  return (
    <article className="border-b border-zinc-800/80 px-4 py-4 md:border-[#2f3336]">
      {/* Cabecera de la tarjeta estilo BeReal */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link
          href={`/profile/${moment.author.id}`}
          prefetch={true}
          className="flex min-w-0 items-center gap-2.5"
        >
          <Avatar src={moment.author.avatar_url} alt={authorName} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white hover:underline">
              {authorName}
            </p>
            <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#71767b]">
              <span>@{moment.author.username}</span>
              <span>·</span>
              <span>{formatMomentTime(moment.created_at)}</span>
              <span>·</span>
              <span
                className={
                  moment.is_late ? "text-amber-400" : "text-emerald-400"
                }
              >
                {formatLateLabel(moment.is_late, moment.late_minutes)}
              </span>
              {moment.location && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5 text-[#8b98a5]">
                    <MapPin className="h-3 w-3" />
                    {moment.location}
                  </span>
                </>
              )}
            </div>
          </div>
        </Link>

        {isOwner && (
          <button
            type="button"
            onClick={() => onDeleteMoment(moment.id)}
            aria-label="Borrar momento de hoy"
            title="Borrar mi momento"
            className="rounded-full p-1.5 text-[#71767b] transition hover:bg-rose-500/10 hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Marco dual de foto */}
      <div
        ref={containerRef}
        className="relative aspect-[3/4] w-full overflow-hidden rounded-3xl border border-zinc-800 bg-[#0a0c10]"
      >
        <img
          src={mainImage}
          alt={`Tuiter Real de ${authorName}`}
          className={`h-full w-full object-cover transition duration-300 ${
            isLocked ? "scale-105 blur-2xl brightness-50" : ""
          }`}
        />

        {/* Ventana flotante superior izquierda arrastrable e intercambiable */}
        <div
          onPointerDown={handlePipPointerDown}
          onPointerMove={handlePipPointerMove}
          onPointerUp={handlePipPointerUp}
          style={{ left: pipOffset.x, top: pipOffset.y }}
          title={isLocked ? undefined : "Toca para cambiar cámara o arrastra"}
          className={`absolute z-10 aspect-[3/4] w-[31%] max-w-[126px] overflow-hidden rounded-2xl border-2 border-black shadow-2xl ${
            isLocked
              ? "pointer-events-none blur-xl brightness-50"
              : "touch-none cursor-grab active:cursor-grabbing"
          }`}
        >
          <img
            src={pipImage}
            alt={`Cámara secundaria de ${authorName}`}
            draggable={false}
            className="h-full w-full select-none object-cover"
          />
        </div>

        {/* Overlay bloqueado si el usuario aún no subió su momento del día */}
        {isLocked && (
          <div
            data-theme-lock="dark"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center"
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white">
              <EyeOff className="h-5 w-5" />
            </div>
            <p className="text-sm font-extrabold text-white">
              Publica para ver el de {authorName}
            </p>
            <p className="mt-1 mb-4 max-w-xs text-xs text-zinc-300">
              Comparte tu Tuiter Real de hoy con cámara trasera y frontal para
              desbloquear los momentos del grupo.
            </p>
            <button
              type="button"
              onClick={onUnlockClick}
              className="touch-manipulation inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-extrabold text-[var(--accent-fg)] transition hover:opacity-90"
            >
              <Camera className="h-4 w-4" />
              <span>Hacer mi Tuiter Real</span>
            </button>
          </div>
        )}
      </div>

      {/* Pie de foto */}
      {moment.caption && !isLocked && (
        <p className="mt-2.5 text-sm leading-relaxed text-[#e7e9ea]">
          {moment.caption}
        </p>
      )}

      {/* Reacciones RealMoji + emojis rápidos */}
      {!isLocked && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {moment.reactions.map((reaction) => (
              <div
                key={reaction.id}
                title={`${getProfileDisplayName(reaction.user)} (${reaction.emoji})`}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-zinc-800 bg-[#16181c]"
              >
                {reaction.realmoji_url ? (
                  <img
                    src={reaction.realmoji_url}
                    alt={`RealMoji de ${getProfileDisplayName(reaction.user)}`}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <Avatar
                    src={reaction.user.avatar_url}
                    alt={getProfileDisplayName(reaction.user)}
                    size="sm"
                    className="h-full w-full"
                  />
                )}
                <span className="absolute -right-1 -bottom-1 flex h-4 w-4 items-center justify-center rounded-full bg-black text-[10px]">
                  {reaction.emoji}
                </span>
              </div>
            ))}

            {currentProfile && (
              <button
                type="button"
                onClick={() => onOpenRealMoji(moment.id)}
                title="Reaccionar con selfie RealMoji"
                className="touch-manipulation inline-flex h-9 items-center gap-1 rounded-full border border-zinc-800 bg-[#16181c] px-3 text-xs font-semibold text-[#e7e9ea] transition hover:border-white/40 hover:text-white"
              >
                <SmilePlus className="h-3.5 w-3.5" />
                <span>RealMoji</span>
              </button>
            )}
          </div>

          {currentProfile && (
            <div className="flex items-center gap-1">
              {REALMOJI_PRESETS.slice(0, 4).map((emoji) => {
                const active = myReaction?.emoji === emoji;
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onQuickReaction(moment.id, emoji)}
                    className={`touch-manipulation flex h-7 w-7 items-center justify-center rounded-full text-sm transition ${
                      active
                        ? "bg-white/20 ring-1 ring-white"
                        : "bg-[#16181c] hover:bg-white/10"
                    }`}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Comentarios breves */}
      {!isLocked && (
        <div className="mt-3 space-y-1.5">
          {moment.comments.length > 2 && !showAllComments && (
            <button
              type="button"
              onClick={() => setShowAllComments(true)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#71767b] hover:text-white"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Ver los {moment.comments.length} comentarios</span>
            </button>
          )}

          {visibleComments.map((comment) => {
            const commentAuthor = getProfileDisplayName(comment.author);
            const canDeleteComment = currentProfile?.id === comment.user_id;
            return (
              <div
                key={comment.id}
                className="flex items-start justify-between gap-2 text-xs"
              >
                <p className="min-w-0 text-[#e7e9ea]">
                  <Link
                    href={`/profile/${comment.author.id}`}
                    className="font-bold text-white hover:underline"
                  >
                    {commentAuthor}
                  </Link>{" "}
                  <span className="break-words text-zinc-300">
                    {comment.content}
                  </span>
                </p>
                {canDeleteComment && (
                  <button
                    type="button"
                    onClick={() => onDeleteComment(moment.id, comment.id)}
                    aria-label="Borrar comentario"
                    className="shrink-0 text-[#71767b] hover:text-rose-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          {currentProfile && (
            <form
              onSubmit={handleSubmitComment}
              className="mt-2 flex items-center gap-2"
            >
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                maxLength={200}
                placeholder="Añade un comentario breve..."
                className="min-w-0 flex-1 rounded-full border border-zinc-800 bg-[#16181c] px-3 py-1.5 text-xs text-white placeholder:text-[#71767b] focus:border-white/30 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingComment || !commentText.trim()}
                aria-label="Enviar comentario"
                className="touch-manipulation inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--contrast-btn-bg)] text-[var(--contrast-btn-fg)] transition hover:opacity-90 disabled:opacity-40"
              >
                {sendingComment ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
              </button>
            </form>
          )}
        </div>
      )}
    </article>
  );
}

export function TuiterRealClient({
  initialTodayMoments,
  initialMyMemories,
  todayDateKey,
  currentProfile,
}: TuiterRealClientProps) {
  const [activeTab, setActiveTab] = useState<RealTab>("today");
  const [todayMoments, setTodayMoments] =
    useState<RealMomentWithMeta[]>(initialTodayMoments);
  const [myMemories, setMyMemories] =
    useState<RealMomentWithMeta[]>(initialMyMemories);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [realMojiTargetId, setRealMojiTargetId] = useState<string | null>(null);
  const [selectedMemory, setSelectedMemory] =
    useState<RealMomentWithMeta | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const initialDate = useMemo(() => new Date(), []);
  const [calendarYear, setCalendarYear] = useState(initialDate.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(initialDate.getMonth());

  const currentUserId = currentProfile?.id ?? null;
  const activeDateKey = todayDateKey || getTodayDateKey();
  const dailyPrompt = getDailyRealPrompt(activeDateKey);
  const latenessInfo = useMemo(
    () => computeLatenessForDate(activeDateKey),
    [activeDateKey]
  );

  const myTodayMoment = useMemo(
    () =>
      currentUserId
        ? todayMoments.find((m) => m.user_id === currentUserId) ?? null
        : null,
    [currentUserId, todayMoments]
  );

  // Realtime para momentos de hoy, reacciones RealMoji y comentarios
  useEffect(() => {
    const supabase = createClient();

    async function refreshMomentById(momentId: string) {
      const { data } = await supabase
        .from("real_moments")
        .select(REAL_MOMENT_SELECT_FIELDS)
        .eq("id", momentId)
        .maybeSingle();

      if (!data) return;
      const hydrated = normalizeRealMomentRow(data as unknown as RawRealMomentRow);

      if (hydrated.moment_date === activeDateKey) {
        setTodayMoments((prev) => {
          const exists = prev.some((m) => m.id === hydrated.id);
          return exists
            ? prev.map((m) => (m.id === hydrated.id ? hydrated : m))
            : [hydrated, ...prev];
        });
      }

      if (currentUserId && hydrated.user_id === currentUserId) {
        setMyMemories((prev) => {
          const exists = prev.some((m) => m.id === hydrated.id);
          return exists
            ? prev.map((m) => (m.id === hydrated.id ? hydrated : m))
            : [hydrated, ...prev];
        });
      }
    }

    const channel = supabase
      .channel(`tuiter-real-${activeDateKey}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "real_moments",
          filter: `moment_date=eq.${activeDateKey}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string }).id;
            if (!deletedId) return;
            setTodayMoments((prev) => prev.filter((m) => m.id !== deletedId));
            setMyMemories((prev) => prev.filter((m) => m.id !== deletedId));
            return;
          }
          const momentId = (payload.new as { id?: string }).id;
          if (momentId) {
            refreshMomentById(momentId);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "real_moment_reactions" },
        (payload) => {
          const momentId =
            (payload.new as { moment_id?: string })?.moment_id ??
            (payload.old as { moment_id?: string })?.moment_id;
          if (momentId) {
            refreshMomentById(momentId);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "real_moment_comments" },
        (payload) => {
          const momentId =
            (payload.new as { moment_id?: string })?.moment_id ??
            (payload.old as { moment_id?: string })?.moment_id;
          if (momentId) {
            refreshMomentById(momentId);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeDateKey, currentUserId]);

  function handleMomentPublished(newMoment: RealMomentWithMeta) {
    setTodayMoments((prev) => {
      const rest = prev.filter((m) => m.id !== newMoment.id);
      return [newMoment, ...rest];
    });
    setMyMemories((prev) => {
      const rest = prev.filter((m) => m.id !== newMoment.id);
      return [newMoment, ...rest];
    });
    setFeedback("¡Tu Tuiter Real de hoy ya está publicado!");
  }

  function handleReactionSaved(reaction: RealMomentReaction) {
    setTodayMoments((prev) =>
      prev.map((m) => {
        if (m.id !== reaction.moment_id) return m;
        const withoutUser = m.reactions.filter(
          (r) => r.user_id !== reaction.user_id
        );
        return { ...m, reactions: [...withoutUser, reaction] };
      })
    );
  }

  async function handleQuickReaction(momentId: string, emoji: string) {
    if (!currentProfile) return;
    const supabase = createClient();

    const targetMoment = todayMoments.find((m) => m.id === momentId);
    const existing = targetMoment?.reactions.find(
      (r) => r.user_id === currentProfile.id
    );

    const { data, error } = await supabase
      .from("real_moment_reactions")
      .upsert(
        {
          moment_id: momentId,
          user_id: currentProfile.id,
          emoji,
          realmoji_url: existing?.realmoji_url ?? null,
        },
        { onConflict: "moment_id,user_id" }
      )
      .select("id, moment_id, user_id, emoji, realmoji_url, created_at")
      .single();

    if (error || !data) {
      setFeedback("No se pudo enviar la reacción.");
      return;
    }

    handleReactionSaved({
      id: String(data.id),
      moment_id: String(data.moment_id),
      user_id: String(data.user_id),
      emoji: String(data.emoji),
      realmoji_url:
        typeof data.realmoji_url === "string" ? data.realmoji_url : null,
      created_at: String(data.created_at),
      user: currentProfile,
    });
  }

  async function handleAddComment(
    momentId: string,
    content: string
  ): Promise<boolean> {
    if (!currentProfile) return false;
    const supabase = createClient();

    const { data, error } = await supabase
      .from("real_moment_comments")
      .insert({
        moment_id: momentId,
        user_id: currentProfile.id,
        content,
      })
      .select(REAL_MOMENT_COMMENT_SELECT_FIELDS)
      .single();

    if (error || !data) {
      setFeedback("No se pudo enviar el comentario.");
      return false;
    }

    const created = normalizeRealMomentCommentRow(
      data as unknown as RawRealMomentCommentRow
    );
    setTodayMoments((prev) =>
      prev.map((m) => {
        if (m.id !== momentId) return m;
        if (m.comments.some((c) => c.id === created.id)) return m;
        return { ...m, comments: [...m.comments, created] };
      })
    );
    return true;
  }

  async function handleDeleteComment(momentId: string, commentId: string) {
    if (!currentUserId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("real_moment_comments")
      .delete()
      .eq("id", commentId)
      .eq("user_id", currentUserId);

    if (error) {
      setFeedback("No se pudo borrar el comentario.");
      return;
    }

    setTodayMoments((prev) =>
      prev.map((m) =>
        m.id === momentId
          ? { ...m, comments: m.comments.filter((c) => c.id !== commentId) }
          : m
      )
    );
  }

  async function handleDeleteMoment(momentId: string) {
    if (!currentUserId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("real_moments")
      .delete()
      .eq("id", momentId)
      .eq("user_id", currentUserId);

    if (error) {
      setFeedback("No se pudo borrar tu momento.");
      return;
    }

    setTodayMoments((prev) => prev.filter((m) => m.id !== momentId));
    setMyMemories((prev) => prev.filter((m) => m.id !== momentId));
  }

  const memoriesByDate = useMemo(() => {
    const map = new Map<string, RealMomentWithMeta>();
    for (const item of myMemories) {
      map.set(item.moment_date, item);
    }
    return map;
  }, [myMemories]);

  const calendarCells = useMemo(
    () => getMonthCalendarCells(calendarYear, calendarMonth),
    [calendarMonth, calendarYear]
  );

  function goPrevMonth() {
    if (calendarMonth === 0) {
      setCalendarYear((y) => y - 1);
      setCalendarMonth(11);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (calendarMonth === 11) {
      setCalendarYear((y) => y + 1);
      setCalendarMonth(0);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  }

  const orderedTodayMoments = useMemo(() => {
    if (!myTodayMoment) return todayMoments;
    return [
      myTodayMoment,
      ...todayMoments.filter((m) => m.id !== myTodayMoment.id),
    ];
  }, [myTodayMoment, todayMoments]);

  return (
    <div className="min-h-screen bg-[#000000]">
      {/* Cabecera minimalista oscura estilo BeReal */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-black/85 pt-[env(safe-area-inset-top)] backdrop-blur-md md:border-[#2f3336] md:pt-0">
        <div className="flex items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-lg font-black tracking-tight text-white">
              Tuiter Real.
            </h1>
            <p className="text-[11px] text-[#71767b]">
              Un momento al día con dos cámaras
            </p>
          </div>

          <div className="flex items-center gap-2">
            <ThemeSwitcher variant="icon" />
            {currentProfile && (
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="touch-manipulation inline-flex items-center gap-1.5 rounded-full bg-[var(--contrast-btn-bg)] px-3.5 py-1.5 text-xs font-extrabold text-[var(--contrast-btn-fg)] transition hover:opacity-90"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{myTodayMoment ? "Actualizar hoy" : "Capturar hoy"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Pestañas Hoy / Mis recuerdos */}
        <div className="grid grid-cols-2 border-t border-zinc-800/80 text-xs font-bold md:border-[#2f3336] sm:text-sm">
          <button
            type="button"
            onClick={() => setActiveTab("today")}
            className={`touch-manipulation relative py-3 text-center transition hover:bg-white/[0.03] ${
              activeTab === "today" ? "text-white" : "text-[#71767b]"
            }`}
          >
            Hoy ({todayMoments.length})
            {activeTab === "today" && (
              <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-[var(--accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("memories")}
            className={`touch-manipulation relative py-3 text-center transition hover:bg-white/[0.03] ${
              activeTab === "memories" ? "text-white" : "text-[#71767b]"
            }`}
          >
            Mis recuerdos ({myMemories.length})
            {activeTab === "memories" && (
              <span className="absolute bottom-0 left-1/2 h-1 w-20 -translate-x-1/2 rounded-full bg-[var(--accent)]" />
            )}
          </button>
        </div>
      </header>

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between border-b border-zinc-800/80 bg-white/10 px-4 py-2.5 text-xs text-white"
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

      {activeTab === "today" ? (
        <div>
          {/* Alerta / reto diario del grupo */}
          <div className="border-b border-zinc-800/80 bg-[#07090c] px-4 py-3.5 md:border-[#2f3336]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-[#16181c] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-200">
                  <Clock className="h-3 w-3 text-amber-400" />
                  <span>
                    Hora del día: {latenessInfo.triggerClock} ·{" "}
                    {latenessInfo.isLate
                      ? formatLateLabel(true, latenessInfo.lateMinutes)
                      : "En ventana a tiempo"}
                  </span>
                </div>
                <p className="mt-2 text-sm font-bold text-white">
                  {dailyPrompt}
                </p>
              </div>
            </div>

            {!currentProfile ? (
              <div className="mt-3">
                <DiscordLoginButton compact />
              </div>
            ) : !myTodayMoment ? (
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="touch-manipulation mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--contrast-btn-bg)] py-3 text-sm font-extrabold text-[var(--contrast-btn-fg)] transition hover:opacity-90"
              >
                <Camera className="h-4 w-4" />
                <span>Compartir mi Tuiter Real de hoy</span>
              </button>
            ) : (
              <p className="mt-2 text-xs text-emerald-400">
                Ya compartiste tu momento de hoy. Toca cualquier mini foto para
                intercambiar cámaras o arrastrarla.
              </p>
            )}
          </div>

          {orderedTodayMoments.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-zinc-800 bg-[#16181c] text-white">
                <Camera className="h-6 w-6" />
              </div>
              <h2 className="text-base font-bold text-white">
                Nadie ha subido su momento hoy todavía
              </h2>
              <p className="mt-1 max-w-xs text-xs text-[#71767b]">
                Estrena el Tuiter Real de hoy con tu foto dual (cámara trasera +
                selfie).
              </p>
            </div>
          ) : (
            <div>
              {orderedTodayMoments.map((moment) => {
                const isOwn = currentUserId === moment.user_id;
                const isLocked = !isOwn && !myTodayMoment;

                return (
                  <RealMomentCard
                    key={moment.id}
                    moment={moment}
                    isLocked={isLocked}
                    currentProfile={currentProfile}
                    onUnlockClick={() => setCameraOpen(true)}
                    onOpenRealMoji={(id) => setRealMojiTargetId(id)}
                    onQuickReaction={handleQuickReaction}
                    onAddComment={handleAddComment}
                    onDeleteComment={handleDeleteComment}
                    onDeleteMoment={handleDeleteMoment}
                  />
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Calendario privado de recuerdos */
        <div className="p-4">
          {!currentProfile ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <Calendar className="mb-3 h-8 w-8 text-[#71767b]" />
              <p className="text-sm font-bold text-white">
                Inicia sesión para ver tu calendario privado de recuerdos
              </p>
              <div className="mt-4">
                <DiscordLoginButton />
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    {formatMonthYearTitle(calendarYear, calendarMonth)}
                  </h2>
                  <p className="text-xs text-[#71767b]">
                    Solo tú puedes ver tu historial completo de recuerdos
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={goPrevMonth}
                    aria-label="Mes anterior"
                    className="touch-manipulation rounded-full border border-zinc-800 p-1.5 text-[#e7e9ea] hover:bg-[#16181c]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goNextMonth}
                    aria-label="Mes siguiente"
                    className="touch-manipulation rounded-full border border-zinc-800 p-1.5 text-[#e7e9ea] hover:bg-[#16181c]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[#71767b]">
                {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div className="mt-1 grid grid-cols-7 gap-1.5">
                {calendarCells.map((cell, index) => {
                  if (!cell.day || !cell.dateKey) {
                    return <div key={`empty-${index}`} className="aspect-[3/4]" />;
                  }

                  const memory = memoriesByDate.get(cell.dateKey);
                  const isToday = cell.dateKey === activeDateKey;

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      disabled={!memory}
                      onClick={() => memory && setSelectedMemory(memory)}
                      className={`relative aspect-[3/4] overflow-hidden rounded-xl border text-xs font-bold transition ${
                        memory
                          ? "touch-manipulation cursor-pointer border-white/30 bg-[#16181c] hover:scale-[1.03]"
                          : isToday
                            ? "border-[#1d9bf0]/60 bg-[#0b121c] text-[#1d9bf0]"
                            : "border-zinc-900 bg-[#090a0d] text-[#536471]"
                      }`}
                    >
                      {memory ? (
                        <>
                          <img
                            src={memory.back_image_url}
                            alt={`Recuerdo del ${cell.dateKey}`}
                            className="h-full w-full object-cover brightness-75"
                          />
                          <span className="absolute inset-x-0 bottom-1 text-center text-[11px] font-extrabold text-white drop-shadow">
                            {cell.day}
                          </span>
                        </>
                      ) : (
                        <span className="flex h-full items-center justify-center">
                          {cell.day}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {cameraOpen && currentProfile && (
        <DualCameraModal
          currentProfile={currentProfile}
          onClose={() => setCameraOpen(false)}
          onPublished={handleMomentPublished}
        />
      )}

      {realMojiTargetId && currentProfile && (
        <RealMojiCaptureModal
          momentId={realMojiTargetId}
          currentProfile={currentProfile}
          onClose={() => setRealMojiTargetId(null)}
          onSaved={handleReactionSaved}
        />
      )}

      {/* Visor de recuerdo individual */}
      {selectedMemory && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recuerdo de Tuiter Real"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#2f3336] bg-[#0a0c10] p-4 text-white">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-extrabold">
                  Recuerdo · {selectedMemory.moment_date}
                </p>
                <p className="text-[11px] text-[#71767b]">
                  {selectedMemory.prompt_text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMemory(null)}
                aria-label="Cerrar recuerdo"
                className="rounded-full p-1.5 text-[#71767b] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl border border-zinc-800">
              <img
                src={selectedMemory.back_image_url}
                alt="Recuerdo cámara trasera"
                className="h-full w-full object-cover"
              />
              <div className="absolute top-3 left-3 aspect-[3/4] w-[30%] overflow-hidden rounded-xl border-2 border-black shadow-xl">
                <img
                  src={selectedMemory.front_image_url}
                  alt="Recuerdo selfie"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            {selectedMemory.caption && (
              <p className="mt-3 text-sm text-[#e7e9ea]">
                {selectedMemory.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
