"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Globe,
  Loader2,
  Lock,
  Search,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  GROUP_COLOR_PRESETS,
  GROUP_EMOJI_PRESETS,
  getGroupColorMeta,
  inviteUsersToGroup,
} from "@/lib/group-actions";
import { getProfileDisplayName } from "@/lib/utils";
import {
  CHAT_GROUP_SELECT_FIELDS,
  normalizeChatGroupRow,
  type ChatGroupColor,
  type ChatGroupWithMeta,
  type Profile,
  type RawChatGroupRow,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";

interface CreateGroupModalProps {
  currentProfile: Profile;
  allMembers: Profile[];
  onClose: () => void;
  onCreated: (group: ChatGroupWithMeta, invitedCount: number) => void;
}

export function CreateGroupModal({
  currentProfile,
  allMembers,
  onClose,
  onCreated,
}: CreateGroupModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [emoji, setEmoji] = useState<string>("💬");
  const [color, setColor] = useState<ChatGroupColor>("blue");
  const [isPrivate, setIsPrivate] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedColorMeta = getGroupColorMeta(color);

  const filteredMembers = useMemo(() => {
    const term = memberSearch.trim().toLowerCase();
    const others = allMembers.filter((m) => m.id !== currentProfile.id);
    if (!term) return others;
    return others.filter((m) => {
      const display = getProfileDisplayName(m).toLowerCase();
      return (
        display.includes(term) || m.username.toLowerCase().includes(term)
      );
    });
  }, [allMembers, currentProfile.id, memberSearch]);

  function toggleMember(userId: string) {
    setSelectedUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const cleanName = name.trim();
    const cleanDescription = description.trim();

    if (cleanName.length < 2) {
      setError("El nombre del grupo debe tener al menos 2 caracteres.");
      return;
    }

    setSubmitting(true);
    setError(null);

    const supabase = createClient();

    const { data: insertedGroup, error: createError } = await supabase
      .from("chat_groups")
      .insert({
        name: cleanName,
        description: cleanDescription,
        emoji,
        color,
        is_private: isPrivate,
        created_by: currentProfile.id,
      })
      .select("id")
      .single();

    if (createError || !insertedGroup?.id) {
      setSubmitting(false);
      setError(
        createError?.message
          ? `No se pudo crear el grupo: ${createError.message}`
          : "No se pudo crear el grupo. Verifica las tablas en Supabase."
      );
      return;
    }

    const groupId = String(insertedGroup.id);

    // Respaldo idempotente por si el trigger aún no terminó o ya insertó al owner
    await supabase.from("chat_group_members").upsert(
      {
        group_id: groupId,
        user_id: currentProfile.id,
        role: "owner",
      },
      { onConflict: "group_id,user_id" }
    );

    let invitedCount = 0;
    if (selectedUserIds.length > 0) {
      const inviteResult = await inviteUsersToGroup({
        supabase,
        groupId,
        inviterId: currentProfile.id,
        inviteeIds: selectedUserIds,
      });
      invitedCount = inviteResult.sentCount;
    }

    const { data: hydratedGroup, error: fetchError } = await supabase
      .from("chat_groups")
      .select(CHAT_GROUP_SELECT_FIELDS)
      .eq("id", groupId)
      .single();

    setSubmitting(false);

    if (fetchError || !hydratedGroup) {
      const fallbackGroup: ChatGroupWithMeta = {
        id: groupId,
        name: cleanName,
        description: cleanDescription,
        emoji,
        color,
        is_private: isPrivate,
        created_by: currentProfile.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        member_count: 1,
        is_member: true,
        my_role: "owner",
        members: [
          {
            id: `owner-${groupId}`,
            group_id: groupId,
            user_id: currentProfile.id,
            role: "owner",
            joined_at: new Date().toISOString(),
            profile: currentProfile,
          },
        ],
        last_message: null,
      };
      onCreated(fallbackGroup, invitedCount);
      return;
    }

    const normalized = normalizeChatGroupRow(
      hydratedGroup as unknown as RawChatGroupRow,
      currentProfile.id,
      null
    );
    onCreated(normalized, invitedCount);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#2f3336] bg-[#000000] text-[#e7e9ea] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2f3336] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl border text-lg ${selectedColorMeta.badgeBgClass} ${selectedColorMeta.badgeBorderClass}`}
            >
              {emoji}
            </span>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Crear grupo de chat
              </h2>
              <p className="text-xs text-[#71767b]">
                Crea una sala pública o privada para la comunidad
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="rounded-full p-2 text-[#71767b] transition hover:bg-[#16181c] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                {error}
              </div>
            )}

            {/* Visibilidad: Público o Privado */}
            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#71767b]">
                Visibilidad del grupo
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                    !isPrivate
                      ? "border-[#1d9bf0] bg-[#1d9bf0]/10"
                      : "border-[#2f3336] bg-[#16181c]/60 hover:bg-[#16181c]"
                  }`}
                >
                  <Globe
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      !isPrivate ? "text-[#1d9bf0]" : "text-[#71767b]"
                    }`}
                  />
                  <div>
                    <p className="text-sm font-bold text-white">Público</p>
                    <p className="text-[11px] leading-snug text-[#71767b]">
                      Visible en Chat; cualquiera puede entrar o recibir invitación.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                    isPrivate
                      ? "border-[#1d9bf0] bg-[#1d9bf0]/10"
                      : "border-[#2f3336] bg-[#16181c]/60 hover:bg-[#16181c]"
                  }`}
                >
                  <Lock
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      isPrivate ? "text-[#1d9bf0]" : "text-[#71767b]"
                    }`}
                  />
                  <div>
                    <p className="text-sm font-bold text-white">Privado</p>
                    <p className="text-[11px] leading-snug text-[#71767b]">
                      Oculto para los demás. Solo se accede por invitación.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Nombre y descripción */}
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="group-name-input"
                    className="text-xs font-semibold uppercase tracking-wide text-[#71767b]"
                  >
                    Nombre del grupo
                  </label>
                  <span className="text-[11px] text-[#71767b]">
                    {name.length}/50
                  </span>
                </div>
                <input
                  id="group-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={50}
                  placeholder="Ej. Noche de Valorant, Salseo VIP, Plan finde..."
                  className="w-full rounded-xl border border-[#2f3336] bg-[#16181c] px-3.5 py-2.5 text-sm text-white placeholder-[#71767b] outline-none transition focus:border-[#1d9bf0]"
                  required
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="group-desc-input"
                    className="text-xs font-semibold uppercase tracking-wide text-[#71767b]"
                  >
                    Descripción corta (opcional)
                  </label>
                  <span className="text-[11px] text-[#71767b]">
                    {description.length}/160
                  </span>
                </div>
                <input
                  id="group-desc-input"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={160}
                  placeholder="De qué va esta sala..."
                  className="w-full rounded-xl border border-[#2f3336] bg-[#16181c] px-3.5 py-2 text-sm text-white placeholder-[#71767b] outline-none transition focus:border-[#1d9bf0]"
                />
              </div>
            </div>

            {/* Icono (emoji) y color */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#71767b]">
                  Icono del grupo
                </p>
                <div className="grid grid-cols-6 gap-1.5">
                  {GROUP_EMOJI_PRESETS.map((itemEmoji) => (
                    <button
                      key={itemEmoji}
                      type="button"
                      onClick={() => setEmoji(itemEmoji)}
                      className={`flex h-9 items-center justify-center rounded-lg border text-base transition ${
                        emoji === itemEmoji
                          ? "border-[#1d9bf0] bg-[#1d9bf0]/15 scale-105"
                          : "border-[#2f3336] bg-[#16181c] hover:border-[#71767b]"
                      }`}
                    >
                      {itemEmoji}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#71767b]">
                  Color distintivo
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {GROUP_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setColor(preset.value)}
                      title={preset.label}
                      className={`flex h-9 items-center justify-center rounded-lg border transition ${
                        color === preset.value
                          ? "border-white bg-[#16181c]"
                          : "border-[#2f3336] bg-[#16181c]/60 hover:border-[#71767b]"
                      }`}
                    >
                      <span
                        className={`h-4 w-4 rounded-full ${preset.swatchClass}`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Selector inicial de miembros a invitar */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#71767b]">
                  <UserPlus className="h-3.5 w-3.5" />
                  Invitar miembros ahora
                </label>
                {selectedUserIds.length > 0 && (
                  <span className="rounded-full bg-[#1d9bf0]/15 px-2 py-0.5 text-[11px] font-semibold text-[#1d9bf0]">
                    {selectedUserIds.length} seleccionado
                    {selectedUserIds.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>

              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71767b]" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Buscar miembro por nombre o @usuario..."
                  className="w-full rounded-xl border border-[#2f3336] bg-[#16181c] py-2 pl-8 pr-3 text-xs text-white placeholder-[#71767b] outline-none transition focus:border-[#1d9bf0]"
                />
              </div>

              <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-[#2f3336] bg-[#16181c]/40 p-1.5">
                {filteredMembers.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#71767b]">
                    No hay miembros que coincidan con la búsqueda.
                  </p>
                ) : (
                  filteredMembers.map((member) => {
                    const isSelected = selectedUserIds.includes(member.id);
                    const display = getProfileDisplayName(member);

                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => toggleMember(member.id)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                          isSelected
                            ? "bg-[#1d9bf0]/15 text-white"
                            : "hover:bg-[#16181c] text-[#e7e9ea]"
                        }`}
                      >
                        <Avatar
                          src={member.avatar_url}
                          alt={display}
                          size="sm"
                          className="h-8 w-8"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-white">
                            {display}
                          </p>
                          <p className="truncate text-[11px] text-[#71767b]">
                            @{member.username}
                          </p>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                            isSelected
                              ? "border-[#1d9bf0] bg-[#1d9bf0] text-white"
                              : "border-[#2f3336] bg-transparent"
                          }`}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-[#71767b]">
                Los usuarios seleccionados recibirán una invitación en su campanita de Notificaciones.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#2f3336] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[#2f3336] px-4 py-2 text-xs font-semibold text-[#e7e9ea] transition hover:bg-[#16181c]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || name.trim().length < 2}
              className="inline-flex items-center gap-2 rounded-full bg-[#1d9bf0] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#1a8cd8] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>{submitting ? "Creando..." : "Crear grupo"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
