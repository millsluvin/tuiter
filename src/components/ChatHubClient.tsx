"use client";

import { useEffect, useState } from "react";
import { Lock, MessagesSquare } from "lucide-react";
import type {
  ChatMessageWithMeta,
  DmConversationWithMeta,
  Profile,
} from "@/types/database";
import { ChatClient } from "@/components/ChatClient";
import { DmPanelClient } from "@/components/DmPanelClient";

export type ChatSectionTab = "group" | "dm";

interface ChatHubClientProps {
  initialMessages: ChatMessageWithMeta[];
  initialConversations: DmConversationWithMeta[];
  allMembers: Profile[];
  currentProfile: Profile | null;
  initialTab?: ChatSectionTab;
  initialTargetUserId?: string | null;
}

export function ChatHubClient({
  initialMessages,
  initialConversations,
  allMembers,
  currentProfile,
  initialTab = "group",
  initialTargetUserId = null,
}: ChatHubClientProps) {
  const [activeTab, setActiveTab] = useState<ChatSectionTab>(
    initialTargetUserId ? "dm" : initialTab
  );

  useEffect(() => {
    if (initialTargetUserId) {
      setActiveTab("dm");
    } else if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, initialTargetUserId]);

  return (
    <div className="flex h-[calc(100dvh-58px)] flex-col bg-[#000000] md:h-screen">
      {/* Selector superior entre Chat grupal y Mensajes privados */}
      <div className="grid shrink-0 grid-cols-2 border-b border-zinc-800/80 bg-[#000000]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md md:border-[#2f3336] md:pt-0">
        <button
          type="button"
          onClick={() => setActiveTab("group")}
          className={`touch-manipulation relative flex items-center justify-center gap-2 py-3 text-xs font-bold transition hover:bg-white/[0.03] sm:text-sm ${
            activeTab === "group" ? "text-white" : "text-[#71767b]"
          }`}
        >
          <MessagesSquare
            className={`h-4 w-4 ${
              activeTab === "group" ? "text-[#1d9bf0]" : ""
            }`}
          />
          <span>Chat grupal</span>
          {activeTab === "group" && (
            <span className="absolute bottom-0 left-1/2 h-1 w-20 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("dm")}
          className={`touch-manipulation relative flex items-center justify-center gap-2 py-3 text-xs font-bold transition hover:bg-white/[0.03] sm:text-sm ${
            activeTab === "dm" ? "text-white" : "text-[#71767b]"
          }`}
        >
          <Lock
            className={`h-4 w-4 ${activeTab === "dm" ? "text-[#1d9bf0]" : ""}`}
          />
          <span>Mensajes privados</span>
          {initialConversations.length > 0 && (
            <span className="rounded-full bg-[#16181c] px-1.5 py-0.5 text-[10px] font-semibold text-[#8b98a5] tabular-nums">
              {initialConversations.length}
            </span>
          )}
          {activeTab === "dm" && (
            <span className="absolute bottom-0 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
          )}
        </button>
      </div>

      {activeTab === "group" ? (
        <ChatClient
          initialMessages={initialMessages}
          currentProfile={currentProfile}
          embedded
        />
      ) : (
        <DmPanelClient
          currentProfile={currentProfile}
          initialConversations={initialConversations}
          allMembers={allMembers}
          initialTargetUserId={initialTargetUserId}
        />
      )}
    </div>
  );
}
