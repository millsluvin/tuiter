"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  Crown,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  getGroupColorMeta,
  inviteUsersToGroup,
  leaveGroup,
} from "@/lib/group-actions";
import { getProfileDisplayName } from "@/lib/utils";
import type { ChatGroupWithMeta, Profile } from "@/types/database";
import { Avatar } from "@/components/Avatar";

interface GroupInfoModalProps {
  group: ChatGroupWithMeta;
  currentProfile: Profile;
  allMembers: Profile[];
  onClose: () => void;
  onGroupUpdated: () => Promise<void> | void;
  onGroupLeftOrDeleted: (groupId: string) => void;
}

export function GroupInfoModal({
  group,
  currentProfile,
  allMembers,
  onClose,
  onGroupUpdated,
  onGroupLeftOrDeleted,
}: GroupInfoModalProps) {
  const [inviteSearch, setInviteSearch] = useState("");
  const [pendingInviteeIds, setPendingInviteeIds] = useState<Set<string>>(
    new Set()
  );
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const colorMeta = getGroupColorMeta(group.color);
  const isOwner =
    group.created_by === currentProfile.id || group.my_role === "owner";
  const memberIds = useMemo(
    () => new Set(group.members.map((m) => m.user_id)),
    [group.members]
  );

  useEffect(() => {
    if (!group.is_member) return;
    let active = true;

    async function loadPendingInvites() {
      const supabase = createClient();
      const { data } = await supabase
        .from("chat_group_invites")
        .select("invitee_id")
        .eq("group_id", group.id)
        .eq("status", "pending");

      if (!active || !data) return;
      setPendingInviteeIds(
        new Set(data.map((row) => String(row.invitee_id)))
      );
    }

    void loadPendingInvites();
    return () => {
      active = false;
    };
  }, [group.id, group.is_member]);

  const invitableUsers = useMemo(() => {
    const term = inviteSearch.trim().toLowerCase();
    const candidates = allMembers.filter(
      (m) => m.id !== currentProfile.id && !memberIds.has(m.id)
    );
    if (!term) return candidates;
    return candidates.filter((m) => {
      const display = getProfileDisplayName(m).toLowerCase();
      return (
        display.includes(term) || m.username.toLowerCase().includes(term)
      );
    });
  }, [allMembers, currentProfile.id, inviteSearch, memberIds]);

  async function handleInviteUser(targetUser: Profile) {
    if (invitingUserId || pendingInviteeIds.has(targetUser.id)) return;
    setInvitingUserId(targetUser.id);
    setFeedback(null);

    const supabase = createClient();
    const { sentCount, error } = await inviteUsersToGroup({
      supabase,
      groupId: group.id,
      inviterId: currentProfile.id,
      inviteeIds: [targetUser.id],
    });

    setInvitingUserId(null);

    if (error) {
      setFeedback(error);
      return;
    }

    setPendingInviteeIds((prev) => {
      const next = new Set(prev);
      next.add(targetUser.id);
      return next;
    });

    if (sentCount > 0) {
      setFeedback(
        `Invitación enviada a ${getProfileDisplayName(targetUser)}.`
      );
    }
  }

  async function handleKickMember(targetUserId: string) {
    if (!isOwner || removingUserId || targetUserId === currentProfile.id) {
      return;
    }
    setRemovingUserId(targetUserId);
    setFeedback(null);

    const supabase = createClient();
    const { error } = await supabase
      .from("chat_group_members")
      .delete()
      .eq("group_id", group.id)
      .eq("user_id", targetUserId);

    setRemovingUserId(null);

    if (error) {
      setFeedback("No se pudo quitar al miembro del grupo.");
      return;
    }

    await onGroupUpdated();
  }

  async function handleLeaveGroup() {
    if (leaving) return;
    setLeaving(true);
    setFeedback(null);

    const supabase = createClient();
    const { error } = await leaveGroup({
      supabase,
      groupId: group.id,
      currentUserId: currentProfile.id,
    });

    setLeaving(false);

    if (error) {
      setFeedback(error);
      return;
    }

    onGroupLeftOrDeleted(group.id);
    onClose();
  }

  async function handleDeleteGroup() {
    if (!isOwner || deletingGroup) return;
    setDeletingGroup(true);
    setFeedback(null);

    const supabase = createClient();
    const { error } = await supabase
      .from("chat_groups")
      .delete()
      .eq("id", group.id)
      .eq("created_by", currentProfile.id);

    setDeletingGroup(false);

    if (error) {
      setFeedback("No se pudo eliminar el grupo.");
      return;
    }

    onGroupLeftOrDeleted(group.id);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#2f3336] bg-[#000000] text-[#e7e9ea] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#2f3336] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border text-xl ${colorMeta.badgeBgClass} ${colorMeta.badgeBorderClass}`}
            >
              {group.emoji}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-extrabold text-white">
                  {group.name}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#2f3336] bg-[#16181c] px-2 py-0.5 text-[11px] font-semibold text-[#e7e9ea]">
                  {group.is_private ? (
                    <>
                      <Lock className="h-3 w-3 text-[#71767b]" />
                      Privado
                    </>
                  ) : (
                    <>
                      <Globe className="h-3 w-3 text-[#1d9bf0]" />
                      Público
                    </>
                  )}
                </span>
              </div>
              {group.description ? (
                <p className="mt-0.5 text-xs text-[#71767b]">
                  {group.description}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-[#71767b]">
                  {group.member_count} miembro
                  {group.member_count === 1 ? "" : "s"}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar información"
            className="rounded-full p-2 text-[#71767b] transition hover:bg-[#16181c] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {feedback && (
            <div className="rounded-xl border border-[#1d9bf0]/40 bg-[#1d9bf0]/10 px-3.5 py-2 text-xs text-[#1d9bf0]">
              {feedback}
            </div>
          )}

          {/* Lista de miembros actuales */}
          <section>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#71767b]">
              <Users className="h-3.5 w-3.5" />
              <span>Miembros ({group.member_count})</span>
            </div>

            <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-[#2f3336] bg-[#16181c]/40 p-1.5">
              {group.members.map((member) => {
                const display = getProfileDisplayName(member.profile);
                const isMemberOwner = member.role === "owner";

                return (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition hover:bg-[#16181c]"
                  >
                    <Link
                      href={`/profile/${member.user_id}`}
                      onClick={onClose}
                      className="flex min-w-0 flex-1 items-center gap-2.5"
                    >
                      <Avatar
                        src={member.profile.avatar_url}
                        alt={display}
                        size="sm"
                        className="h-8 w-8"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-white hover:underline">
                            {display}
                          </span>
                          {isMemberOwner && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
                              <Crown className="h-2.5 w-2.5" />
                              Creador
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-[#71767b]">
                          @{member.profile.username}
                        </p>
                      </div>
                    </Link>

                    {isOwner && member.user_id !== currentProfile.id && (
                      <button
                        type="button"
                        onClick={() => handleKickMember(member.user_id)}
                        disabled={removingUserId === member.user_id}
                        title="Quitar del grupo"
                        className="rounded-lg p-1.5 text-[#71767b] transition hover:bg-red-500/15 hover:text-red-400 disabled:opacity-50"
                      >
                        {removingUserId === member.user_id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserMinus className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Invitar más gente al grupo */}
          {group.is_member && (
            <section>
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#71767b]">
                <UserPlus className="h-3.5 w-3.5" />
                <span>Invitar a más amigos</span>
              </div>

              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71767b]" />
                <input
                  type="text"
                  value={inviteSearch}
                  onChange={(e) => setInviteSearch(e.target.value)}
                  placeholder="Buscar por nombre o @usuario..."
                  className="w-full rounded-xl border border-[#2f3336] bg-[#16181c] py-2 pl-8 pr-3 text-xs text-white placeholder-[#71767b] outline-none transition focus:border-[#1d9bf0]"
                />
              </div>

              <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-[#2f3336] bg-[#16181c]/40 p-1.5">
                {invitableUsers.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#71767b]">
                    Todos los miembros disponibles ya están en el grupo.
                  </p>
                ) : (
                  invitableUsers.map((candidate) => {
                    const display = getProfileDisplayName(candidate);
                    const isPending = pendingInviteeIds.has(candidate.id);
                    const isSending = invitingUserId === candidate.id;

                    return (
                      <div
                        key={candidate.id}
                        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 hover:bg-[#16181c]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar
                            src={candidate.avatar_url}
                            alt={display}
                            size="sm"
                            className="h-8 w-8"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-white">
                              {display}
                            </p>
                            <p className="truncate text-[11px] text-[#71767b]">
                              @{candidate.username}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleInviteUser(candidate)}
                          disabled={isPending || isSending}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                            isPending
                              ? "border border-[#2f3336] bg-[#16181c] text-[#71767b]"
                              : "bg-[#1d9bf0] text-white hover:bg-[#1a8cd8] disabled:opacity-60"
                          }`}
                        >
                          {isSending ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : isPending ? (
                            <>
                              <Check className="h-3 w-3" />
                              Invitado
                            </>
                          ) : (
                            <>
                              <UserPlus className="h-3 w-3" />
                              Invitar
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2f3336] px-5 py-3.5">
          {group.is_member && !isOwner ? (
            <button
              type="button"
              onClick={handleLeaveGroup}
              disabled={leaving}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 px-3.5 py-1.5 text-xs font-semibold text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
            >
              {leaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              <span>Salir del grupo</span>
            </button>
          ) : isOwner ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDeleteGroup}
                  disabled={deletingGroup}
                  className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  {deletingGroup && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Confirmar borrado</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-full border border-[#2f3336] px-3 py-1.5 text-xs text-[#e7e9ea] hover:bg-[#16181c]"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 px-3.5 py-1.5 text-xs font-semibold text-red-400 transition hover:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Eliminar grupo</span>
              </button>
            )
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#2f3336] px-4 py-1.5 text-xs font-semibold text-[#e7e9ea] transition hover:bg-[#16181c]"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
