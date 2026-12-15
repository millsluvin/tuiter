"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  HelpCircle,
  IdCard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageSquareHeart,
  NotebookPen,
  Palette,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
  VenetianMask,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { primePostCacheList } from "@/lib/post-cache";
import { PushNotificationsToggle } from "@/components/PushNotificationsToggle";
import {
  addLikeToPost,
  addRetweetToPost,
  addSalseoToPost,
  fetchHydratedPostById,
  removeLikeFromPost,
  removeRetweetFromPost,
  removeSalseoFromPost,
} from "@/lib/post-actions";
import { usePostInteractions } from "@/lib/use-post-interactions";
import {
  DEFAULT_BANNER_COLOR,
  MAX_ANON_QUESTION_LENGTH,
  MAX_BIO_LENGTH,
  MAX_MOOD_TEXT_LENGTH,
  MAX_POST_LENGTH,
  MAX_WALL_NOTE_LENGTH,
  MOOD_PRESETS,
  PROFILE_BANNER_PRESETS,
  WALL_NOTE_COLORS,
  formatJoinMonth,
  formatRelativeTime,
  getProfileBannerPresentation,
  getProfileDisplayName,
  getWallNoteColorClasses,
  isValidHexColor,
} from "@/lib/utils";
import {
  ANON_QUESTION_SELECT_FIELDS,
  PROFILE_CARD_SELECT_FIELDS,
  WALL_NOTE_SELECT_FIELDS,
  normalizeAnonQuestionRow,
  normalizeProfileCardRow,
  normalizeWallNoteRow,
  type AnonymousQuestion,
  type LikeRecord,
  type PostWithMeta,
  type Profile,
  type ProfileCardData,
  type RawAnonQuestionRow,
  type RawProfileCardRow,
  type RawWallNoteRow,
  type RetweetRecord,
  type SalseoRecord,
  type WallNoteColor,
  type WallNoteWithAuthor,
} from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { DiscordLoginButton } from "@/components/DiscordLoginButton";
import { FollowButton } from "@/components/FollowButton";
import { MentionText } from "@/components/MentionText";
import { PostCard } from "@/components/PostCard";
import { ProfileCardModal } from "@/components/ProfileCardModal";
import { QuotePostModal } from "@/components/QuotePostModal";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

export type ProfileTab = "posts" | "retweets" | "wall" | "questions" | "bookmarks";

interface ProfileClientProps {
  profile: Profile;
  initialPosts: PostWithMeta[];
  initialRetweetedPosts: PostWithMeta[];
  initialBookmarkedPosts: PostWithMeta[];
  initialWallNotes: WallNoteWithAuthor[];
  initialAnonQuestions: AnonymousQuestion[];
  initialProfileCard: ProfileCardData | null;
  initialTab?: ProfileTab;
  followerProfiles: Profile[];
  followingProfiles: Profile[];
  isFollowingInitial: boolean;
  currentProfile: Profile | null;
}

export function ProfileClient({
  profile: initialProfile,
  initialPosts,
  initialRetweetedPosts,
  initialBookmarkedPosts,
  initialWallNotes,
  initialAnonQuestions,
  initialProfileCard,
  initialTab = "posts",
  followerProfiles,
  followingProfiles,
  isFollowingInitial,
  currentProfile,
}: ProfileClientProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [posts, setPosts] = useState<PostWithMeta[]>(initialPosts);
  const [retweetedPosts, setRetweetedPosts] = useState<PostWithMeta[]>(
    initialRetweetedPosts
  );
  const [bookmarkedPosts, setBookmarkedPosts] = useState<PostWithMeta[]>(
    initialBookmarkedPosts
  );
  const [wallNotes, setWallNotes] =
    useState<WallNoteWithAuthor[]>(initialWallNotes);
  const [anonQuestions, setAnonQuestions] =
    useState<AnonymousQuestion[]>(initialAnonQuestions);
  const [profileCard, setProfileCard] = useState<ProfileCardData | null>(
    initialProfileCard
  );
  const [cardModalOpen, setCardModalOpen] = useState(false);

  const currentUserId = currentProfile?.id ?? null;
  const isOwnProfile = currentUserId === profile.id;

  const [activeTab, setActiveTab] = useState<ProfileTab>(
    initialTab === "bookmarks" && !isOwnProfile ? "posts" : initialTab
  );
  const [editingProfile, setEditingProfile] = useState(false);
  const [bioDraft, setBioDraft] = useState(initialProfile.bio ?? "");
  const [moodEmojiDraft, setMoodEmojiDraft] = useState(
    initialProfile.mood_emoji ?? ""
  );
  const [moodTextDraft, setMoodTextDraft] = useState(
    initialProfile.mood_text ?? ""
  );
  const [bannerColorDraft, setBannerColorDraft] = useState(
    initialProfile.banner_color || DEFAULT_BANNER_COLOR
  );
  const [notifyFollowedDraft, setNotifyFollowedDraft] = useState(
    initialProfile.notify_followed_posts
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [syncingDiscord, setSyncingDiscord] = useState(false);
  const [signingOutMobile, setSigningOutMobile] = useState(false);

  const [followersCount, setFollowersCount] = useState(followerProfiles.length);
  const [followModal, setFollowModal] = useState<
    "followers" | "following" | null
  >(null);

  const [wallNoteText, setWallNoteText] = useState("");
  const [wallNoteColor, setWallNoteColor] = useState<WallNoteColor>("default");
  const [submittingWallNote, setSubmittingWallNote] = useState(false);

  const [questionDraft, setQuestionDraft] = useState("");
  const [submittingQuestion, setSubmittingQuestion] = useState(false);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [deletingQuestionId, setDeletingQuestionId] = useState<string | null>(
    null
  );

  const [quotingPost, setQuotingPost] = useState<PostWithMeta | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const displayName = getProfileDisplayName(profile);

  const totalLikesReceived = posts.reduce(
    (sum, post) => sum + post.likes.length,
    0
  );

  useEffect(() => {
    primePostCacheList(posts);
  }, [posts]);

  useEffect(() => {
    setProfile(initialProfile);
    setBioDraft(initialProfile.bio ?? "");
    setMoodEmojiDraft(initialProfile.mood_emoji ?? "");
    setMoodTextDraft(initialProfile.mood_text ?? "");
    setBannerColorDraft(initialProfile.banner_color || DEFAULT_BANNER_COLOR);
    setNotifyFollowedDraft(initialProfile.notify_followed_posts);
    setPosts(initialPosts);
    setRetweetedPosts(initialRetweetedPosts);
    setBookmarkedPosts(initialBookmarkedPosts);
    setWallNotes(initialWallNotes);
    setAnonQuestions(initialAnonQuestions);
    setProfileCard(initialProfileCard);
    setFollowersCount(followerProfiles.length);
    setActiveTab(
      initialTab === "bookmarks" && !isOwnProfile ? "posts" : initialTab
    );
  }, [
    followerProfiles.length,
    initialAnonQuestions,
    initialBookmarkedPosts,
    initialPosts,
    initialProfile,
    initialProfileCard,
    initialRetweetedPosts,
    initialTab,
    initialWallNotes,
    isOwnProfile,
  ]);

  useEffect(() => {
    const supabase = createClient();

    function applyToAllPostLists(
      updater: (list: PostWithMeta[]) => PostWithMeta[]
    ) {
      setPosts(updater);
      setRetweetedPosts(updater);
      setBookmarkedPosts(updater);
    }

    const channel = supabase
      .channel(`profile-realtime-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "posts",
          filter: `user_id=eq.${profile.id}`,
        },
        async (payload) => {
          const newRow = payload.new as { id?: string; is_anonymous?: boolean };
          if (!newRow.id || newRow.is_anonymous) return;

          const fullPost = await fetchHydratedPostById(
            supabase,
            newRow.id,
            currentUserId
          );
          if (!fullPost) return;
          setPosts((prev) => {
            if (prev.some((p) => p.id === fullPost.id)) return prev;
            return [fullPost, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "posts",
        },
        (payload) => {
          const updated = payload.new as {
            id?: string;
            content?: string;
            edited_at?: string | null;
          };
          if (!updated.id) return;
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === updated.id
                ? {
                    ...post,
                    content:
                      typeof updated.content === "string"
                        ? updated.content
                        : post.content,
                    edited_at: updated.edited_at ?? post.edited_at,
                  }
                : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "posts",
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          applyToAllPostLists((prev) => prev.filter((p) => p.id !== deletedId));
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "likes" },
        (payload) => {
          const newLike = payload.new as Partial<LikeRecord>;
          if (!newLike.id || !newLike.post_id || !newLike.user_id) return;
          const record: LikeRecord = {
            id: newLike.id,
            post_id: newLike.post_id,
            user_id: newLike.user_id,
          };
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === record.post_id ? addLikeToPost(post, record) : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "likes" },
        (payload) => {
          const oldLike = payload.old as Partial<LikeRecord>;
          if (!oldLike.id && !oldLike.user_id) return;
          applyToAllPostLists((prev) =>
            prev.map((post) => {
              if (oldLike.post_id && post.id !== oldLike.post_id) return post;
              return removeLikeFromPost(post, {
                id: oldLike.id,
                user_id: oldLike.user_id,
              });
            })
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "retweets" },
        (payload) => {
          const newRt = payload.new as Partial<RetweetRecord>;
          if (!newRt.id || !newRt.post_id || !newRt.user_id) return;
          const record: RetweetRecord = {
            id: newRt.id,
            post_id: newRt.post_id,
            user_id: newRt.user_id,
          };
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === record.post_id ? addRetweetToPost(post, record) : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "retweets" },
        (payload) => {
          const oldRt = payload.old as Partial<RetweetRecord>;
          if (!oldRt.id && !oldRt.user_id) return;
          applyToAllPostLists((prev) =>
            prev.map((post) => {
              if (oldRt.post_id && post.id !== oldRt.post_id) return post;
              return removeRetweetFromPost(post, {
                id: oldRt.id,
                user_id: oldRt.user_id,
              });
            })
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "salseo_reactions" },
        (payload) => {
          const newS = payload.new as Partial<SalseoRecord>;
          if (!newS.id || !newS.post_id || !newS.user_id) return;
          const record: SalseoRecord = {
            id: newS.id,
            post_id: newS.post_id,
            user_id: newS.user_id,
          };
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === record.post_id ? addSalseoToPost(post, record) : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "salseo_reactions" },
        (payload) => {
          const oldS = payload.old as Partial<SalseoRecord>;
          if (!oldS.id && !oldS.user_id) return;
          applyToAllPostLists((prev) =>
            prev.map((post) => {
              if (oldS.post_id && post.id !== oldS.post_id) return post;
              return removeSalseoFromPost(post, {
                id: oldS.id,
                user_id: oldS.user_id,
              });
            })
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "replies" },
        (payload) => {
          const postId = (payload.new as { post_id?: string }).post_id;
          if (!postId) return;
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === postId
                ? { ...post, reply_count: post.reply_count + 1 }
                : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "replies" },
        (payload) => {
          const postId = (payload.old as { post_id?: string }).post_id;
          if (!postId) return;
          applyToAllPostLists((prev) =>
            prev.map((post) =>
              post.id === postId
                ? { ...post, reply_count: Math.max(0, post.reply_count - 1) }
                : post
            )
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "profile_wall_notes",
          filter: `profile_id=eq.${profile.id}`,
        },
        async (payload) => {
          const insertedId = (payload.new as { id?: string }).id;
          if (!insertedId) return;
          const { data } = await supabase
            .from("profile_wall_notes")
            .select(WALL_NOTE_SELECT_FIELDS)
            .eq("id", insertedId)
            .maybeSingle();
          if (!data) return;
          const note = normalizeWallNoteRow(data as unknown as RawWallNoteRow);
          setWallNotes((prev) => {
            if (prev.some((n) => n.id === note.id)) return prev;
            return [note, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "profile_wall_notes",
          filter: `profile_id=eq.${profile.id}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setWallNotes((prev) => prev.filter((n) => n.id !== deletedId));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "profile_anonymous_questions",
          filter: `profile_id=eq.${profile.id}`,
        },
        async (payload) => {
          const insertedId = (payload.new as { id?: string }).id;
          if (!insertedId) return;
          const { data } = await supabase
            .from("profile_anonymous_questions")
            .select(ANON_QUESTION_SELECT_FIELDS)
            .eq("id", insertedId)
            .maybeSingle();
          if (!data) return;
          const item = normalizeAnonQuestionRow(
            data as unknown as RawAnonQuestionRow
          );
          setAnonQuestions((prev) => {
            if (prev.some((q) => q.id === item.id)) return prev;
            return [item, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profile_anonymous_questions",
          filter: `profile_id=eq.${profile.id}`,
        },
        async (payload) => {
          const updatedId = (payload.new as { id?: string }).id;
          if (!updatedId) return;
          const { data } = await supabase
            .from("profile_anonymous_questions")
            .select(ANON_QUESTION_SELECT_FIELDS)
            .eq("id", updatedId)
            .maybeSingle();
          if (!data) return;
          const item = normalizeAnonQuestionRow(
            data as unknown as RawAnonQuestionRow
          );
          setAnonQuestions((prev) => {
            const exists = prev.some((q) => q.id === item.id);
            return exists
              ? prev.map((q) => (q.id === item.id ? item : q))
              : [item, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "profile_anonymous_questions",
          filter: `profile_id=eq.${profile.id}`,
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string }).id;
          if (!deletedId) return;
          setAnonQuestions((prev) => prev.filter((q) => q.id !== deletedId));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "profile_cards",
          filter: `profile_id=eq.${profile.id}`,
        },
        async () => {
          const { data } = await supabase
            .from("profile_cards")
            .select(PROFILE_CARD_SELECT_FIELDS)
            .eq("profile_id", profile.id)
            .maybeSingle();
          if (data) {
            setProfileCard(
              normalizeProfileCardRow(data as unknown as RawProfileCardRow)
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, profile.id]);

  const activePostSetter =
    activeTab === "retweets"
      ? setRetweetedPosts
      : activeTab === "bookmarks"
        ? setBookmarkedPosts
        : setPosts;

  const {
    toggleLike,
    toggleRetweet,
    toggleSalseo,
    toggleBookmark,
    editPost,
    deletePost,
    togglePin,
  } = usePostInteractions({
    currentUserId,
    pinnedPostId: profile.pinned_post_id,
    setPosts: activePostSetter,
    setFeedback,
    onPinnedChange: (nextPinnedId) => {
      setProfile((prev) => ({ ...prev, pinned_post_id: nextPinnedId }));
    },
    onBookmarkChange: (targetPost, isBookmarked) => {
      const syncBookmark = (list: PostWithMeta[]) =>
        list.map((p) =>
          p.id === targetPost.id ? { ...p, is_bookmarked: isBookmarked } : p
        );
      setPosts(syncBookmark);
      setRetweetedPosts(syncBookmark);

      if (isOwnProfile) {
        setBookmarkedPosts((prev) => {
          if (!isBookmarked) {
            return prev.filter((p) => p.id !== targetPost.id);
          }
          if (prev.some((p) => p.id === targetPost.id)) {
            return syncBookmark(prev);
          }
          return [{ ...targetPost, is_bookmarked: true }, ...prev];
        });
      }
    },
  });

  const sortedPosts = useMemo(() => {
    if (!profile.pinned_post_id) return posts;
    const pinned = posts.find((p) => p.id === profile.pinned_post_id);
    if (!pinned) return posts;
    return [pinned, ...posts.filter((p) => p.id !== profile.pinned_post_id)];
  }, [posts, profile.pinned_post_id]);

  async function handleSaveProfile() {
    if (!isOwnProfile || savingProfile) return;
    setSavingProfile(true);
    setFeedback(null);

    const trimmedBio = bioDraft.trim();
    const trimmedEmoji = moodEmojiDraft.trim();
    const trimmedMoodText = moodTextDraft.trim();
    const trimmedBannerDraft = bannerColorDraft.trim();
    const isPresetBanner = PROFILE_BANNER_PRESETS.some(
      (item) => item.key === trimmedBannerDraft
    );
    const nextBannerColor = isPresetBanner
      ? trimmedBannerDraft
      : activeBanner.hexFallback;

    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        bio: trimmedBio,
        mood_emoji: trimmedEmoji,
        mood_text: trimmedMoodText,
        banner_color: nextBannerColor,
        notify_followed_posts: notifyFollowedDraft,
        updated_at: new Date().toISOString(),
      })
      .eq("id", profile.id);

    setSavingProfile(false);

    if (error) {
      setFeedback(
        error.message
          ? `No se pudo guardar el perfil: ${error.message}`
          : "No se pudo guardar el perfil."
      );
      return;
    }

    setProfile((prev) => ({
      ...prev,
      bio: trimmedBio,
      mood_emoji: trimmedEmoji,
      mood_text: trimmedMoodText,
      banner_color: nextBannerColor,
      notify_followed_posts: notifyFollowedDraft,
    }));
    setEditingProfile(false);
  }

  async function handleSyncWithDiscord() {
    if (!isOwnProfile || syncingDiscord) return;
    setSyncingDiscord(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/sync-discord-profile", {
        method: "POST",
      });
      const payload = (await response.json()) as {
        profile?: {
          username?: string;
          display_name?: string;
          avatar_url?: string | null;
          avatar_is_custom?: boolean;
        };
        error?: string;
      };

      if (!response.ok || !payload.profile) {
        setFeedback(
          payload.error ?? "No se pudo sincronizar con tu cuenta de Discord."
        );
        return;
      }

      setProfile((prev) => ({
        ...prev,
        username: payload.profile?.username ?? prev.username,
        display_name: payload.profile?.display_name ?? prev.display_name,
        avatar_url: payload.profile?.avatar_url ?? prev.avatar_url,
        avatar_is_custom: Boolean(payload.profile?.avatar_is_custom),
      }));
      setFeedback("Foto y nombre sincronizados con Discord.");
      router.refresh();
    } catch {
      setFeedback("No se pudo sincronizar con tu cuenta de Discord.");
    } finally {
      setSyncingDiscord(false);
    }
  }

  async function handleMobileSignOut() {
    if (!isOwnProfile || signingOutMobile) return;
    setSigningOutMobile(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.refresh();
    } finally {
      setSigningOutMobile(false);
    }
  }

  async function handleSubmitWallNote(event: React.FormEvent) {
    event.preventDefault();
    if (!currentProfile || !wallNoteText.trim() || submittingWallNote) return;

    setSubmittingWallNote(true);
    setFeedback(null);

    const supabase = createClient();
    const { data, error } = await supabase
      .from("profile_wall_notes")
      .insert({
        profile_id: profile.id,
        author_id: currentProfile.id,
        content: wallNoteText.trim(),
        bg_color: wallNoteColor,
      })
      .select(WALL_NOTE_SELECT_FIELDS)
      .single();

    setSubmittingWallNote(false);

    if (error || !data) {
      console.error("Error al firmar el muro:", error);
      setFeedback(
        error?.message
          ? `No se pudo dejar la firma en el muro: ${error.message}`
          : "No se pudo dejar la firma en el muro."
      );
      return;
    }

    const created = normalizeWallNoteRow(data as unknown as RawWallNoteRow);
    setWallNotes((prev) => {
      if (prev.some((n) => n.id === created.id)) return prev;
      return [created, ...prev];
    });
    setWallNoteText("");
    setWallNoteColor("default");
  }

  async function handleSubmitAnonQuestion(event: React.FormEvent) {
    event.preventDefault();
    if (!currentProfile || !questionDraft.trim() || submittingQuestion) return;

    setSubmittingQuestion(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setFeedback("Tu sesión caducó. Vuelve a iniciar sesión con Discord.");
        return;
      }

      const { error } = await supabase
        .from("profile_anonymous_questions")
        .insert({
          profile_id: profile.id,
          sender_id: user.id,
          question: questionDraft.trim(),
        });

      if (error) {
        console.error("Error al enviar pregunta anónima:", error);
        setFeedback(
          error.message
            ? `No se pudo enviar tu pregunta anónima: ${error.message}`
            : "No se pudo enviar tu pregunta anónima."
        );
        return;
      }

      setQuestionDraft("");
      setFeedback("Tu pregunta anónima se ha enviado en privado.");
    } catch (err) {
      console.error("Error inesperado al enviar pregunta anónima:", err);
      setFeedback("No se pudo enviar tu pregunta anónima.");
    } finally {
      setSubmittingQuestion(false);
    }
  }

  async function handlePublishAnswer(questionId: string) {
    if (!isOwnProfile || answeringId) return;
    const answerText = (answerDrafts[questionId] ?? "").trim();
    if (!answerText || answerText.length > MAX_POST_LENGTH) return;

    setAnsweringId(questionId);
    setFeedback(null);

    const supabase = createClient();
    const { data, error } = await supabase
      .from("profile_anonymous_questions")
      .update({
        answer: answerText,
        is_published: true,
        answered_at: new Date().toISOString(),
      })
      .eq("id", questionId)
      .eq("profile_id", profile.id)
      .select(ANON_QUESTION_SELECT_FIELDS)
      .single();

    setAnsweringId(null);

    if (error || !data) {
      console.error("Error al publicar respuesta:", error);
      setFeedback(
        error?.message
          ? `No se pudo publicar la respuesta en el muro: ${error.message}`
          : "No se pudo publicar la respuesta en el muro."
      );
      return;
    }

    const updated = normalizeAnonQuestionRow(
      data as unknown as RawAnonQuestionRow
    );
    setAnonQuestions((prev) =>
      prev.map((q) => (q.id === updated.id ? updated : q))
    );
    setAnswerDrafts((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setFeedback("Respuesta publicada en tu muro.");
  }

  async function handleDeleteAnonQuestion(questionId: string) {
    if (!isOwnProfile || deletingQuestionId) return;
    setDeletingQuestionId(questionId);

    const supabase = createClient();
    const { error } = await supabase
      .from("profile_anonymous_questions")
      .delete()
      .eq("id", questionId)
      .eq("profile_id", profile.id);

    setDeletingQuestionId(null);

    if (error) {
      console.error("Error al eliminar pregunta:", error);
      setFeedback(
        error.message
          ? `No se pudo eliminar la pregunta: ${error.message}`
          : "No se pudo eliminar la pregunta."
      );
      return;
    }

    setAnonQuestions((prev) => prev.filter((q) => q.id !== questionId));
  }

  const pendingQuestions = useMemo(
    () => anonQuestions.filter((q) => !q.is_published),
    [anonQuestions]
  );

  const publishedQuestions = useMemo(
    () => anonQuestions.filter((q) => q.is_published),
    [anonQuestions]
  );

  const wallTimeline = useMemo(() => {
    const items: Array<
      | { kind: "note"; sortDate: string; note: WallNoteWithAuthor }
      | { kind: "qa"; sortDate: string; qa: AnonymousQuestion }
    > = [
      ...wallNotes.map((note) => ({
        kind: "note" as const,
        sortDate: note.created_at,
        note,
      })),
      ...publishedQuestions.map((qa) => ({
        kind: "qa" as const,
        sortDate: qa.answered_at ?? qa.created_at,
        qa,
      })),
    ];

    return items.sort(
      (a, b) => new Date(b.sortDate).getTime() - new Date(a.sortDate).getTime()
    );
  }, [publishedQuestions, wallNotes]);

  async function handleDeleteWallNote(noteId: string) {
    if (!currentUserId) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("profile_wall_notes")
      .delete()
      .eq("id", noteId);

    if (error) {
      setFeedback("No se pudo borrar la firma.");
      return;
    }

    setWallNotes((prev) => prev.filter((n) => n.id !== noteId));
  }

  const hasMood = Boolean(profile.mood_emoji) || Boolean(profile.mood_text);
  const activeBanner = getProfileBannerPresentation(
    editingProfile ? bannerColorDraft : profile.banner_color
  );
  const modalUsers =
    followModal === "followers" ? followerProfiles : followingProfiles;

  return (
    <div>
      {/* Barra superior */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-zinc-800/80 bg-[#000000]/85 px-4 py-2.5 backdrop-blur-md md:border-[#2f3336]">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/"
            aria-label="Volver al inicio"
            className="touch-manipulation rounded-full p-2 text-[#e7e9ea] transition hover:bg-[#16181c]"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-white">
              {displayName}
            </h1>
            <p className="text-xs text-[#71767b]">
              {posts.length}{" "}
              {posts.length === 1 ? "publicación" : "publicaciones"}
            </p>
          </div>
        </div>

        <ThemeSwitcher variant="icon" />
      </header>

      {/* Portada y cabecera del perfil */}
      <div>
        <div
          className="h-32 w-full transition-colors duration-200 sm:h-40"
          style={activeBanner.style}
        />

        <div className="border-b border-zinc-800/80 px-4 pb-4 md:border-[#2f3336]">
          <div className="-mt-12 flex items-end justify-between gap-2 md:gap-3">
            <Avatar
              src={profile.avatar_url}
              alt={displayName}
              size="xl"
              className="border-4 border-[#000000] ring-0"
            />

            {isOwnProfile ? (
              !editingProfile && (
                <>
                  {/* Acciones compactas en móvil */}
                  <div className="flex items-center justify-end gap-1.5 md:hidden">
                    <button
                      type="button"
                      onClick={() => setEditingProfile(true)}
                      className="touch-manipulation inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#2f3336] bg-[#000000] px-3 text-xs font-bold text-white transition hover:bg-[#16181c]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Editar perfil</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardModalOpen(true)}
                      aria-label="Tarjeta de perfil"
                      title="Tarjeta de perfil"
                      className="touch-manipulation inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#1d9bf0]/40 bg-[#1d9bf0]/15 text-[#1d9bf0] transition hover:bg-[#1d9bf0]/25"
                    >
                      <IdCard className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleMobileSignOut}
                      disabled={signingOutMobile}
                      aria-label="Cerrar sesión"
                      title="Cerrar sesión"
                      className="touch-manipulation inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#2f3336] bg-[#000000] text-[#71767b] transition hover:border-rose-500/40 hover:text-rose-400 disabled:opacity-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Acciones completas en escritorio */}
                  <div className="hidden flex-wrap items-center justify-end gap-2 md:flex">
                    <button
                      type="button"
                      onClick={() => setCardModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-3.5 py-1.5 text-xs font-bold text-white transition hover:border-[#1d9bf0]/50 hover:text-[#1d9bf0]"
                    >
                      <IdCard className="h-3.5 w-3.5 text-[#1d9bf0]" />
                      <span>Tarjeta de perfil</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingProfile(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#16181c]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Editar perfil y estado</span>
                    </button>
                  </div>
                </>
              )
            ) : (
              <>
                {/* Acciones compactas en móvil: Seguir + iconos a la derecha */}
                <div className="flex items-center justify-end gap-1.5 md:hidden">
                  <FollowButton
                    targetUserId={profile.id}
                    currentUserId={currentUserId}
                    initialFollowing={isFollowingInitial}
                    onChange={(nextFollowing) => {
                      setFollowersCount((prev) =>
                        nextFollowing ? prev + 1 : Math.max(0, prev - 1)
                      );
                    }}
                  />
                  {currentProfile && (
                    <Link
                      href={`/chat?tab=dm&user=${profile.id}`}
                      prefetch={true}
                      aria-label="Enviar mensaje privado"
                      title="Mensaje privado"
                      className="touch-manipulation inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#2f3336] bg-[#16181c] text-white transition hover:border-[#1d9bf0]/50 hover:text-[#1d9bf0]"
                    >
                      <Mail className="h-4 w-4" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setCardModalOpen(true)}
                    aria-label="Ver tarjeta de perfil"
                    title="Tarjeta de perfil"
                    className="touch-manipulation inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#1d9bf0]/40 bg-[#1d9bf0]/15 text-[#1d9bf0] transition hover:bg-[#1d9bf0]/25"
                  >
                    <IdCard className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("questions")}
                    aria-label="Enviar pregunta anónima"
                    title="Pregunta anónima"
                    className="touch-manipulation inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-purple-500/45 bg-purple-500/20 text-purple-200 transition hover:bg-purple-500/30"
                  >
                    <HelpCircle className="h-4 w-4 text-purple-300" />
                  </button>
                </div>

                {/* Botón principal de seguimiento en escritorio */}
                <div className="hidden items-center justify-end md:flex">
                  <FollowButton
                    targetUserId={profile.id}
                    currentUserId={currentUserId}
                    initialFollowing={isFollowingInitial}
                    onChange={(nextFollowing) => {
                      setFollowersCount((prev) =>
                        nextFollowing ? prev + 1 : Math.max(0, prev - 1)
                      );
                    }}
                  />
                </div>
              </>
            )}
          </div>

          <div className="mt-3 flex flex-col gap-2 md:flex-row md:items-start md:justify-between md:gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold text-white">
                  {displayName}
                </h2>
                {hasMood && !editingProfile && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1d9bf0]/30 bg-[#1d9bf0]/10 px-2.5 py-0.5 text-xs font-medium text-[#e7e9ea]">
                    {profile.mood_emoji && <span>{profile.mood_emoji}</span>}
                    {profile.mood_text && <span>{profile.mood_text}</span>}
                  </span>
                )}
              </div>
              <p className="text-sm text-[#71767b]">@{profile.username}</p>
            </div>

            {!isOwnProfile && (
              <div className="hidden shrink-0 flex-wrap items-center justify-end gap-1.5 md:flex">
                {currentProfile && (
                  <Link
                    href={`/chat?tab=dm&user=${profile.id}`}
                    prefetch={true}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-2.5 py-1.5 text-xs font-bold text-white transition hover:border-[#1d9bf0]/50 hover:text-[#1d9bf0]"
                  >
                    <Mail className="h-3.5 w-3.5 text-[#1d9bf0]" />
                    <span>Mensaje</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setCardModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-[#16181c] px-2.5 py-1.5 text-xs font-bold text-white transition hover:border-[#1d9bf0]/50 hover:text-[#1d9bf0]"
                >
                  <IdCard className="h-3.5 w-3.5 text-[#1d9bf0]" />
                  <span>Tarjeta de perfil</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("questions")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-500/10 px-2.5 py-1.5 text-xs font-bold text-purple-200 transition hover:bg-purple-500/20"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-purple-300" />
                  <span>Pregunta anónima</span>
                </button>
              </div>
            )}
          </div>

          {editingProfile ? (
            <div className="mt-3 space-y-3 rounded-2xl border border-[#2f3336] bg-[#16181c] p-3.5">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">
                    Estado / Mood actual
                  </label>
                  {(moodEmojiDraft || moodTextDraft) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoodEmojiDraft("");
                        setMoodTextDraft("");
                      }}
                      className="text-[11px] text-[#71767b] hover:text-rose-400"
                    >
                      Limpiar estado
                    </button>
                  )}
                </div>

                <div className="mb-2 flex flex-wrap gap-1.5">
                  {MOOD_PRESETS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setMoodEmojiDraft(emoji)}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm transition ${
                        moodEmojiDraft === emoji
                          ? "bg-[#1d9bf0]/25 ring-1 ring-[#1d9bf0]"
                          : "bg-black/40 hover:bg-white/10"
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={moodEmojiDraft}
                    onChange={(e) => setMoodEmojiDraft(e.target.value)}
                    maxLength={8}
                    placeholder="😎"
                    aria-label="Emoji de estado"
                    className="w-14 rounded-xl border border-[#2f3336] bg-black/40 px-2.5 py-1.5 text-center text-sm text-white focus:border-[#1d9bf0] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={moodTextDraft}
                    onChange={(e) => setMoodTextDraft(e.target.value)}
                    maxLength={MAX_MOOD_TEXT_LENGTH}
                    placeholder="Ej: jugando ranked, estudiando, tomando café..."
                    aria-label="Texto de estado"
                    className="min-w-0 flex-1 rounded-xl border border-[#2f3336] bg-black/40 px-3 py-1.5 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-white">
                  Biografía
                </label>
                <textarea
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  maxLength={MAX_BIO_LENGTH}
                  rows={2}
                  placeholder="Cuéntale algo breve a tus amigos..."
                  className="w-full resize-none rounded-xl border border-[#2f3336] bg-black/40 p-2.5 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-[#1d9bf0] focus:outline-none"
                />
                <span className="text-[11px] text-[#71767b] tabular-nums">
                  {MAX_BIO_LENGTH - bioDraft.length} caracteres restantes
                </span>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Palette className="h-3.5 w-3.5 text-[#1d9bf0]" />
                    Color del banner
                  </span>
                  <span className="text-[11px] text-[#71767b]">
                    {activeBanner.label}
                  </span>
                </div>

                {/* Vista previa en tiempo real sin sombra */}
                <div
                  className="mb-3 h-12 w-full rounded-xl border border-[#2f3336] transition-colors duration-200"
                  style={activeBanner.style}
                />

                <div className="flex flex-wrap items-center gap-2">
                  {PROFILE_BANNER_PRESETS.map((preset) => {
                    const selected = bannerColorDraft === preset.key;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => setBannerColorDraft(preset.key)}
                        title={preset.label}
                        aria-label={`Color de banner ${preset.label}`}
                        style={{ backgroundColor: preset.hex }}
                        className={`relative flex h-7 w-7 items-center justify-center rounded-full border transition ${
                          selected
                            ? "scale-110 border-white ring-2 ring-[#1d9bf0]"
                            : "border-white/25 opacity-90 hover:scale-105 hover:opacity-100"
                        }`}
                      >
                        {selected && (
                          <Check className="h-3.5 w-3.5 text-white drop-shadow" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label
                    title="Abrir paleta de colores completa"
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      isValidHexColor(bannerColorDraft)
                        ? "border-[#1d9bf0] bg-[#1d9bf0]/15 text-white"
                        : "border-[#2f3336] bg-black/40 text-[#e7e9ea] hover:border-[#536471]"
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-white/30"
                      style={{ backgroundColor: activeBanner.hexFallback }}
                    />
                    <input
                      type="color"
                      aria-label="Paleta libre de color del banner"
                      value={activeBanner.hexFallback}
                      onChange={(e) => setBannerColorDraft(e.target.value)}
                      className="sr-only"
                    />
                    <span>Elegir cualquier color</span>
                  </label>

                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#2f3336] bg-black/40 px-3 py-1">
                    <span className="text-[11px] font-medium text-[#71767b]">
                      HEX
                    </span>
                    <input
                      type="text"
                      aria-label="Código hexadecimal del banner"
                      value={
                        PROFILE_BANNER_PRESETS.some(
                          (item) => item.key === bannerColorDraft
                        )
                          ? activeBanner.hexFallback.toUpperCase()
                          : bannerColorDraft.toUpperCase()
                      }
                      onChange={(e) => setBannerColorDraft(e.target.value)}
                      maxLength={7}
                      placeholder="#1D9BF0"
                      className="w-20 bg-transparent text-xs font-semibold uppercase text-white placeholder:text-[#71767b] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <ThemeSwitcher variant="grid" />

              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#2f3336] bg-black/35 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">
                    Avatar y nombre de Discord
                  </p>
                  <p className="text-[11px] text-[#71767b]">
                    Actualiza al instante tu foto de perfil y apodo desde Discord
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSyncWithDiscord}
                  disabled={syncingDiscord}
                  className="touch-manipulation inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#5865F2]/50 bg-[#5865F2]/15 px-3 py-1.5 text-xs font-bold text-[#c7d2fe] transition hover:bg-[#5865F2]/25 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      syncingDiscord ? "animate-spin" : ""
                    }`}
                  />
                  <span>
                    {syncingDiscord ? "Sincronizando..." : "Sincronizar"}
                  </span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#2f3336] bg-black/35 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">
                    Nuevos posts de seguidos
                  </p>
                  <p className="text-[11px] text-[#71767b]">
                    Recibir aviso en la campanita cuando alguien a quien sigues
                    publique un post
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notifyFollowedDraft}
                  aria-label="Nuevos posts de seguidos"
                  onClick={() => setNotifyFollowedDraft((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                    notifyFollowedDraft
                      ? "border-[#1d9bf0] bg-[#1d9bf0]"
                      : "border-[#2f3336] bg-[#2f3336]"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      notifyFollowedDraft ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <PushNotificationsToggle compact />

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProfile(false);
                    setBioDraft(profile.bio ?? "");
                    setMoodEmojiDraft(profile.mood_emoji ?? "");
                    setMoodTextDraft(profile.mood_text ?? "");
                    setBannerColorDraft(
                      profile.banner_color || DEFAULT_BANNER_COLOR
                    );
                    setNotifyFollowedDraft(profile.notify_followed_posts);
                  }}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[#e7e9ea] hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1 rounded-full bg-[#1d9bf0] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1a8cd8] disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {savingProfile ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </div>
          ) : (
            profile.bio && (
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#e7e9ea]">
                {profile.bio}
              </p>
            )
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#71767b]">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Se unió en {formatJoinMonth(profile.created_at)}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
            <button
              type="button"
              onClick={() => setFollowModal("following")}
              className="hover:underline"
            >
              <strong className="text-white tabular-nums">
                {followingProfiles.length}
              </strong>{" "}
              <span className="text-[#71767b]">Siguiendo</span>
            </button>
            <button
              type="button"
              onClick={() => setFollowModal("followers")}
              className="hover:underline"
            >
              <strong className="text-white tabular-nums">
                {followersCount}
              </strong>{" "}
              <span className="text-[#71767b]">Seguidores</span>
            </button>
            <span>
              <strong className="text-white tabular-nums">
                {posts.length}
              </strong>{" "}
              <span className="text-[#71767b]">Publicaciones</span>
            </span>
            <span>
              <strong className="text-white tabular-nums">
                {totalLikesReceived}
              </strong>{" "}
              <span className="text-[#71767b]">Me gusta</span>
            </span>
          </div>
        </div>
      </div>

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

      {/* Pestañas del perfil */}
      <div className="flex overflow-x-auto overflow-y-hidden border-b border-zinc-800/80 text-xs font-semibold [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:text-sm md:border-[#2f3336]">
        <button
          type="button"
          onClick={() => setActiveTab("posts")}
          className={`relative min-w-[76px] flex-1 whitespace-nowrap px-3 py-3 text-center transition hover:bg-white/[0.03] ${
            activeTab === "posts" ? "text-white" : "text-[#71767b]"
          }`}
        >
          Posts
          {activeTab === "posts" && (
            <span className="absolute bottom-0 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("retweets")}
          className={`relative min-w-[92px] flex-1 whitespace-nowrap px-3 py-3 text-center transition hover:bg-white/[0.03] ${
            activeTab === "retweets" ? "text-white" : "text-[#71767b]"
          }`}
        >
          Retuits ({retweetedPosts.length})
          {activeTab === "retweets" && (
            <span className="absolute bottom-0 left-1/2 h-1 w-12 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("wall")}
          className={`relative min-w-[88px] flex-1 whitespace-nowrap px-3 py-3 text-center transition hover:bg-white/[0.03] ${
            activeTab === "wall" ? "text-white" : "text-[#71767b]"
          }`}
        >
          Muro ({wallNotes.length + publishedQuestions.length})
          {activeTab === "wall" && (
            <span className="absolute bottom-0 left-1/2 h-1 w-12 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("questions")}
          className={`relative inline-flex min-w-[104px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-3 text-center transition hover:bg-white/[0.03] ${
            activeTab === "questions" ? "text-purple-200" : "text-[#71767b]"
          }`}
        >
          <span>Preguntas</span>
          {isOwnProfile && pendingQuestions.length > 0 ? (
            <span className="rounded-full bg-purple-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {pendingQuestions.length}
            </span>
          ) : (
            <span>({publishedQuestions.length})</span>
          )}
          {activeTab === "questions" && (
            <span className="absolute bottom-0 left-1/2 h-1 w-12 -translate-x-1/2 rounded-full bg-purple-500" />
          )}
        </button>

        {isOwnProfile && (
          <button
            type="button"
            onClick={() => setActiveTab("bookmarks")}
            className={`relative inline-flex min-w-[104px] flex-1 items-center justify-center gap-1 whitespace-nowrap px-3 py-3 text-center transition hover:bg-white/[0.03] ${
              activeTab === "bookmarks" ? "text-white" : "text-[#71767b]"
            }`}
          >
            <Lock className="h-3 w-3 text-[#71767b]" />
            <span>Guardados</span>
            {activeTab === "bookmarks" && (
              <span className="absolute bottom-0 left-1/2 h-1 w-12 -translate-x-1/2 rounded-full bg-[#1d9bf0]" />
            )}
          </button>
        )}
      </div>

      {/* Contenido de cada pestaña */}
      {activeTab === "posts" &&
        (sortedPosts.length === 0 ? (
          <div className="px-4 py-14 text-center text-sm text-[#71767b]">
            {isOwnProfile
              ? "Todavía no has publicado nada. ¡Vuelve al inicio y escribe tu primer post!"
              : `${displayName} aún no ha publicado ningún mensaje.`}
          </div>
        ) : (
          <div>
            {sortedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                currentUserId={currentUserId}
                isPinnedCard={profile.pinned_post_id === post.id}
                isPinnedByUser={profile.pinned_post_id === post.id}
                onToggleLike={toggleLike}
                onToggleRetweet={toggleRetweet}
                onQuote={(target) => {
                  if (!currentProfile) {
                    setFeedback("Inicia sesión con Discord para citar.");
                    return;
                  }
                  setQuotingPost(target);
                }}
                onToggleSalseo={toggleSalseo}
                onToggleBookmark={toggleBookmark}
                onEdit={editPost}
                onTogglePin={togglePin}
                onDelete={deletePost}
              />
            ))}
          </div>
        ))}

      {activeTab === "retweets" &&
        (retweetedPosts.length === 0 ? (
          <div className="px-4 py-14 text-center text-sm text-[#71767b]">
            {displayName} aún no ha retuiteado ninguna publicación.
          </div>
        ) : (
          <div>
            {retweetedPosts.map((post) => (
              <PostCard
                key={`rt-${post.id}`}
                post={post}
                currentUserId={currentUserId}
                retweetedByLabel={profile.username}
                onToggleLike={toggleLike}
                onToggleRetweet={toggleRetweet}
                onQuote={(target) => {
                  if (!currentProfile) {
                    setFeedback("Inicia sesión con Discord para citar.");
                    return;
                  }
                  setQuotingPost(target);
                }}
                onToggleSalseo={toggleSalseo}
                onToggleBookmark={toggleBookmark}
                onEdit={editPost}
                onDelete={deletePost}
              />
            ))}
          </div>
        ))}

      {activeTab === "wall" && (
        <div>
          {currentProfile ? (
            <form
              onSubmit={handleSubmitWallNote}
              className="border-b border-[#2f3336] px-4 py-3.5"
            >
              <div className="flex gap-3">
                <Avatar
                  src={currentProfile.avatar_url}
                  alt={getProfileDisplayName(currentProfile)}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div
                    className={`rounded-2xl border p-3 transition-colors ${getWallNoteColorClasses(
                      wallNoteColor
                    )}`}
                  >
                    <textarea
                      value={wallNoteText}
                      onChange={(e) => setWallNoteText(e.target.value)}
                      maxLength={MAX_WALL_NOTE_LENGTH}
                      rows={2}
                      placeholder={`Deja un post-it o firma pública en el muro de ${displayName}...`}
                      className="w-full resize-none bg-transparent text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:outline-none"
                    />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        title="Color de la nota"
                        className="mr-1 inline-flex items-center gap-1 text-[11px] text-[#71767b]"
                      >
                        <Palette className="h-3.5 w-3.5" />
                        Color:
                      </span>
                      {WALL_NOTE_COLORS.map((colorOption) => (
                        <button
                          key={colorOption.key}
                          type="button"
                          onClick={() => setWallNoteColor(colorOption.key)}
                          title={colorOption.label}
                          aria-label={`Color ${colorOption.label}`}
                          className={`h-5 w-5 rounded-full border transition ${
                            colorOption.swatchClass
                          } ${
                            wallNoteColor === colorOption.key
                              ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-black"
                              : "opacity-75 hover:opacity-100"
                          }`}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs text-[#71767b] tabular-nums">
                        {MAX_WALL_NOTE_LENGTH - wallNoteText.length} restantes
                      </span>
                      <button
                        type="submit"
                        disabled={
                          submittingWallNote ||
                          wallNoteText.trim().length === 0 ||
                          wallNoteText.length > MAX_WALL_NOTE_LENGTH
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#1d9bf0] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#1a8cd8] disabled:opacity-50"
                      >
                        {submittingWallNote && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        )}
                        <span>Firmar muro</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-3 border-b border-[#2f3336] bg-[#16181c]/40 px-4 py-3.5">
              <p className="text-xs text-[#71767b]">
                Inicia sesión con Discord para dejar una firma en este muro.
              </p>
              <DiscordLoginButton compact />
            </div>
          )}

          {wallTimeline.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <NotebookPen className="mb-2 h-6 w-6 text-[#1d9bf0]" />
              <p className="text-sm font-semibold text-white">
                El muro de firmas está vacío
              </p>
              <p className="mt-1 text-xs text-[#71767b]">
                Sé el primero en dejarle un post-it de recuerdo a {displayName}.
              </p>
            </div>
          ) : (
            <div className="space-y-3 p-4">
              {wallTimeline.map((item) => {
                if (item.kind === "qa") {
                  const qa = item.qa;
                  return (
                    <div
                      key={`qa-wall-${qa.id}`}
                      className="rounded-2xl border border-purple-500/30 bg-purple-500/10 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-200">
                          <VenetianMask className="h-3.5 w-3.5 text-purple-300" />
                          Pregunta anónima respondida
                          <span className="font-normal text-[#71767b]">
                            · {formatRelativeTime(qa.answered_at ?? qa.created_at)}
                          </span>
                        </span>
                        {isOwnProfile && (
                          <button
                            type="button"
                            onClick={() => handleDeleteAnonQuestion(qa.id)}
                            aria-label="Borrar respuesta del muro"
                            className="rounded-full p-1 text-[#71767b] transition hover:bg-rose-500/10 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <p className="mt-2 rounded-xl border border-purple-500/20 bg-black/30 px-3 py-2 text-xs italic text-purple-100/90">
                        “{qa.question}”
                      </p>

                      {qa.answer && (
                        <div className="mt-2.5 flex items-start gap-2.5">
                          <Avatar
                            src={profile.avatar_url}
                            alt={displayName}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-white">
                              {displayName}{" "}
                              <span className="font-normal text-[#71767b]">
                                @{profile.username}
                              </span>
                            </p>
                            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-[#e7e9ea]">
                              <MentionText text={qa.answer} />
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }

                const note = item.note;
                const noteAuthorName = getProfileDisplayName(note.author);
                const canDeleteNote =
                  currentUserId === note.author_id ||
                  currentUserId === note.profile_id;

                return (
                  <div
                    key={note.id}
                    className={`rounded-2xl border p-3.5 transition ${getWallNoteColorClasses(
                      note.bg_color
                    )}`}
                  >
                    <div className="flex gap-3">
                      <Link
                        href={`/profile/${note.author.id}`}
                        className="shrink-0"
                      >
                        <Avatar
                          src={note.author.avatar_url}
                          alt={noteAuthorName}
                          size="sm"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5 text-xs">
                            <Link
                              href={`/profile/${note.author.id}`}
                              className="truncate font-bold text-white hover:underline"
                            >
                              {noteAuthorName}
                            </Link>
                            <span className="truncate text-[#71767b]">
                              @{note.author.username}
                            </span>
                            <span className="text-[#71767b]">·</span>
                            <span className="shrink-0 text-[#71767b]">
                              {formatRelativeTime(note.created_at)}
                            </span>
                          </div>
                          {canDeleteNote && (
                            <button
                              type="button"
                              onClick={() => handleDeleteWallNote(note.id)}
                              aria-label="Borrar firma"
                              className="rounded-full p-1 text-[#71767b] transition hover:bg-rose-500/10 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#e7e9ea]">
                          <MentionText text={note.content} />
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "questions" && (
        <div>
          {!isOwnProfile ? (
            <>
              {currentProfile ? (
                <form
                  onSubmit={handleSubmitAnonQuestion}
                  className="border-b border-[#2f3336] bg-purple-500/[0.04] px-4 py-4"
                >
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-purple-200">
                    <VenetianMask className="h-4 w-4 text-purple-300" />
                    <span>
                      Envía una pregunta o recado anónimo a {displayName}
                    </span>
                  </div>
                  <p className="mb-3 text-xs text-[#71767b]">
                    Tu nombre y foto nunca se mostrarán. Si {displayName} decide
                    responderla, se publicará en su muro.
                  </p>
                  <textarea
                    value={questionDraft}
                    onChange={(e) => setQuestionDraft(e.target.value)}
                    maxLength={MAX_ANON_QUESTION_LENGTH}
                    rows={3}
                    placeholder={`Pregúntale lo que quieras a ${displayName}...`}
                    className="w-full resize-none rounded-2xl border border-[#2f3336] bg-[#16181c] p-3 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-purple-500 focus:outline-none"
                  />
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="text-xs text-[#71767b] tabular-nums">
                      {MAX_ANON_QUESTION_LENGTH - questionDraft.length} restantes
                    </span>
                    <button
                      type="submit"
                      disabled={
                        submittingQuestion ||
                        questionDraft.trim().length === 0 ||
                        questionDraft.length > MAX_ANON_QUESTION_LENGTH
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-purple-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-purple-500 disabled:opacity-50"
                    >
                      {submittingQuestion ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>Enviar en anónimo</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-3 border-b border-[#2f3336] bg-[#16181c]/40 px-4 py-4">
                  <p className="text-xs text-[#71767b]">
                    Inicia sesión con Discord para enviar una pregunta anónima.
                  </p>
                  <DiscordLoginButton compact />
                </div>
              )}

              {publishedQuestions.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <MessageSquareHeart className="mb-2 h-6 w-6 text-purple-300" />
                  <p className="text-sm font-semibold text-white">
                    Aún no hay preguntas publicadas
                  </p>
                  <p className="mt-1 text-xs text-[#71767b]">
                    Envíale la primera pregunta anónima arriba.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 p-4">
                  {publishedQuestions.map((qa) => (
                    <div
                      key={qa.id}
                      className="rounded-2xl border border-purple-500/30 bg-purple-500/10 p-4"
                    >
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-purple-200">
                        <VenetianMask className="h-3.5 w-3.5 text-purple-300" />
                        Pregunta anónima ·{" "}
                        {formatRelativeTime(qa.answered_at ?? qa.created_at)}
                      </p>
                      <p className="mt-1.5 text-sm font-medium text-white">
                        “{qa.question}”
                      </p>
                      {qa.answer && (
                        <p className="mt-2 whitespace-pre-wrap break-words border-t border-purple-500/20 pt-2 text-sm text-[#e7e9ea]">
                          <MentionText text={qa.answer} />
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="divide-y divide-[#2f3336]">
              {/* Bandeja privada del dueño */}
              <div className="p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                    <Lock className="h-4 w-4 text-purple-300" />
                    Bandeja privada ({pendingQuestions.length} pendientes)
                  </h3>
                  <span className="text-[11px] text-[#71767b]">
                    Solo tú ves las sin responder
                  </span>
                </div>

                {pendingQuestions.length === 0 ? (
                  <p className="rounded-2xl border border-[#2f3336] bg-[#16181c]/40 px-4 py-6 text-center text-xs text-[#71767b]">
                    No tienes preguntas anónimas pendientes por ahora.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {pendingQuestions.map((qa) => {
                      const draft = answerDrafts[qa.id] ?? "";
                      const isAnswering = answeringId === qa.id;
                      const isDeleting = deletingQuestionId === qa.id;

                      return (
                        <div
                          key={qa.id}
                          className="rounded-2xl border border-purple-500/30 bg-[#16181c] p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-purple-300">
                              <VenetianMask className="h-3.5 w-3.5" />
                              Anónimo · {formatRelativeTime(qa.created_at)}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleDeleteAnonQuestion(qa.id)}
                              disabled={isDeleting || isAnswering}
                              className="text-xs font-semibold text-[#71767b] hover:text-rose-400"
                            >
                              {isDeleting ? "Descartando..." : "Descartar"}
                            </button>
                          </div>

                          <p className="mt-1.5 text-sm font-medium text-white">
                            “{qa.question}”
                          </p>

                          <textarea
                            value={draft}
                            onChange={(e) =>
                              setAnswerDrafts((prev) => ({
                                ...prev,
                                [qa.id]: e.target.value,
                              }))
                            }
                            maxLength={MAX_POST_LENGTH}
                            rows={2}
                            placeholder="Escribe tu respuesta para publicarla en tu muro..."
                            className="mt-2.5 w-full resize-none rounded-xl border border-[#2f3336] bg-black/40 p-2.5 text-sm text-[#e7e9ea] placeholder:text-[#71767b] focus:border-purple-500 focus:outline-none"
                          />

                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-[11px] text-[#71767b] tabular-nums">
                              {MAX_POST_LENGTH - draft.length} restantes
                            </span>
                            <button
                              type="button"
                              onClick={() => handlePublishAnswer(qa.id)}
                              disabled={
                                isAnswering ||
                                draft.trim().length === 0 ||
                                draft.length > MAX_POST_LENGTH
                              }
                              className="inline-flex items-center gap-1.5 rounded-full bg-purple-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-purple-500 disabled:opacity-50"
                            >
                              {isAnswering && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              <span>Responder y publicar en el muro</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Publicadas */}
              <div className="p-4">
                <h3 className="mb-3 text-sm font-bold text-white">
                  Publicadas en tu muro ({publishedQuestions.length})
                </h3>

                {publishedQuestions.length === 0 ? (
                  <p className="text-xs text-[#71767b]">
                    Cuando respondas una pregunta aparecerá aquí y en la pestaña
                    Muro.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {publishedQuestions.map((qa) => (
                      <div
                        key={qa.id}
                        className="rounded-2xl border border-purple-500/25 bg-purple-500/10 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-purple-200">
                            Respondida{" "}
                            {formatRelativeTime(qa.answered_at ?? qa.created_at)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteAnonQuestion(qa.id)}
                            aria-label="Borrar pregunta publicada"
                            className="rounded-full p-1 text-[#71767b] hover:bg-rose-500/10 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-1 text-xs italic text-purple-100/90">
                          “{qa.question}”
                        </p>
                        {qa.answer && (
                          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#e7e9ea]">
                            <MentionText text={qa.answer} />
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "bookmarks" && isOwnProfile && (
        <div>
          <div className="flex items-center gap-2 border-b border-[#2f3336] bg-[#16181c]/50 px-4 py-2.5 text-xs text-[#71767b]">
            <Lock className="h-3.5 w-3.5 text-[#1d9bf0]" />
            <span>
              Esta sección es privada: solo tú puedes ver tus posts guardados.
            </span>
          </div>

          {bookmarkedPosts.length === 0 ? (
            <div className="px-4 py-14 text-center text-sm text-[#71767b]">
              Aún no has guardado ningún post. Pulsa el icono de marcador en
              cualquier publicación para tenerla aquí a mano.
            </div>
          ) : (
            <div>
              {bookmarkedPosts.map((post) => (
                <PostCard
                  key={`bm-${post.id}`}
                  post={post}
                  currentUserId={currentUserId}
                  onToggleLike={toggleLike}
                  onToggleRetweet={toggleRetweet}
                  onQuote={(target) => setQuotingPost(target)}
                  onToggleSalseo={toggleSalseo}
                  onToggleBookmark={toggleBookmark}
                  onEdit={editPost}
                  onDelete={deletePost}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal de Seguidores / Siguiendo */}
      {followModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setFollowModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#2f3336] bg-[#000000] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#2f3336] px-4 py-3">
              <h3 className="text-base font-extrabold text-white">
                {followModal === "followers" ? "Seguidores" : "Siguiendo"}
              </h3>
              <button
                type="button"
                onClick={() => setFollowModal(null)}
                className="rounded-full p-1 text-[#71767b] hover:bg-[#16181c] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {modalUsers.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-[#71767b]">
                  {followModal === "followers"
                    ? "Aún no tiene seguidores."
                    : "Todavía no sigue a nadie."}
                </p>
              ) : (
                <ul className="space-y-1">
                  {modalUsers.map((person) => (
                    <li key={person.id}>
                      <Link
                        href={`/profile/${person.id}`}
                        onClick={() => setFollowModal(null)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2 transition hover:bg-[#16181c]"
                      >
                        <Avatar
                          src={person.avatar_url}
                          alt={getProfileDisplayName(person)}
                          size="md"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-white">
                            {getProfileDisplayName(person)}
                          </p>
                          <p className="truncate text-xs text-[#71767b]">
                            @{person.username}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {cardModalOpen && (
        <ProfileCardModal
          profile={profile}
          card={profileCard}
          isOwner={isOwnProfile}
          onClose={() => setCardModalOpen(false)}
          onSaved={(updated) => {
            setProfileCard(updated);
            setFeedback("Tarjeta de perfil guardada.");
          }}
        />
      )}

      {quotingPost && currentProfile && (
        <QuotePostModal
          quotedPost={quotingPost}
          currentProfile={currentProfile}
          onClose={() => setQuotingPost(null)}
          onPostCreated={(newPost) => {
            if (isOwnProfile && !newPost.is_anonymous) {
              setPosts((prev) => [newPost, ...prev]);
            }
          }}
        />
      )}
    </div>
  );
}
