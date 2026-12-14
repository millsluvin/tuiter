"use client";

import type { Dispatch, SetStateAction } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  addLikeToPost,
  addRetweetToPost,
  addSalseoToPost,
  performDeletePost,
  performEditPost,
  performToggleBookmark,
  performToggleLike,
  performTogglePinPost,
  performToggleRetweet,
  performToggleSalseo,
  removeLikeFromPost,
  removeRetweetFromPost,
  removeSalseoFromPost,
} from "@/lib/post-actions";
import type {
  LikeRecord,
  PostWithMeta,
  RetweetRecord,
  SalseoRecord,
} from "@/types/database";

interface UsePostInteractionsOptions {
  currentUserId: string | null;
  pinnedPostId: string | null;
  setPosts: Dispatch<SetStateAction<PostWithMeta[]>>;
  setFeedback: Dispatch<SetStateAction<string | null>>;
  onPinnedChange?: (nextPinnedId: string | null) => void;
  onBookmarkChange?: (post: PostWithMeta, isBookmarked: boolean) => void;
}

export function usePostInteractions({
  currentUserId,
  pinnedPostId,
  setPosts,
  setFeedback,
  onPinnedChange,
  onBookmarkChange,
}: UsePostInteractionsOptions) {
  async function toggleLike(targetPost: PostWithMeta) {
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para dar me gusta.");
      return;
    }

    setFeedback(null);
    const existing = targetPost.likes.find((l) => l.user_id === currentUserId);
    const optimistic: LikeRecord = {
      id: `temp-${currentUserId}-${targetPost.id}`,
      post_id: targetPost.id,
      user_id: currentUserId,
    };

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== targetPost.id) return post;
        return existing
          ? removeLikeFromPost(post, { user_id: currentUserId })
          : addLikeToPost(post, optimistic);
      })
    );

    const supabase = createClient();
    const { data, error } = await performToggleLike(
      supabase,
      targetPost.id,
      currentUserId,
      existing
    );

    if (error) {
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== targetPost.id) return post;
          return existing
            ? addLikeToPost(post, existing)
            : removeLikeFromPost(post, { user_id: currentUserId });
        })
      );
      setFeedback("No se pudo actualizar el me gusta.");
      return;
    }

    if (data) {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === targetPost.id ? addLikeToPost(post, data) : post
        )
      );
    }
  }

  async function toggleRetweet(targetPost: PostWithMeta) {
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para retuitear.");
      return;
    }

    setFeedback(null);
    const existing = targetPost.retweets.find(
      (r) => r.user_id === currentUserId
    );
    const optimistic: RetweetRecord = {
      id: `temp-rt-${currentUserId}-${targetPost.id}`,
      post_id: targetPost.id,
      user_id: currentUserId,
    };

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== targetPost.id) return post;
        return existing
          ? removeRetweetFromPost(post, { user_id: currentUserId })
          : addRetweetToPost(post, optimistic);
      })
    );

    const supabase = createClient();
    const { data, error } = await performToggleRetweet(
      supabase,
      targetPost.id,
      currentUserId,
      existing
    );

    if (error) {
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== targetPost.id) return post;
          return existing
            ? addRetweetToPost(post, existing)
            : removeRetweetFromPost(post, { user_id: currentUserId });
        })
      );
      setFeedback("No se pudo actualizar el retuit.");
      return;
    }

    if (data) {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === targetPost.id ? addRetweetToPost(post, data) : post
        )
      );
    }
  }

  async function toggleSalseo(targetPost: PostWithMeta) {
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para marcar salseo 👀.");
      return;
    }

    setFeedback(null);
    const existing = targetPost.salseo_reactions.find(
      (s) => s.user_id === currentUserId
    );
    const optimistic: SalseoRecord = {
      id: `temp-salseo-${currentUserId}-${targetPost.id}`,
      post_id: targetPost.id,
      user_id: currentUserId,
    };

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== targetPost.id) return post;
        return existing
          ? removeSalseoFromPost(post, { user_id: currentUserId })
          : addSalseoToPost(post, optimistic);
      })
    );

    const supabase = createClient();
    const { data, error } = await performToggleSalseo(
      supabase,
      targetPost.id,
      currentUserId,
      existing
    );

    if (error) {
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== targetPost.id) return post;
          return existing
            ? addSalseoToPost(post, existing)
            : removeSalseoFromPost(post, { user_id: currentUserId });
        })
      );
      setFeedback("No se pudo registrar la reacción 👀.");
      return;
    }

    if (data) {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === targetPost.id ? addSalseoToPost(post, data) : post
        )
      );
    }
  }

  async function toggleBookmark(targetPost: PostWithMeta) {
    if (!currentUserId) {
      setFeedback("Inicia sesión con Discord para guardar posts en favoritos.");
      return;
    }

    setFeedback(null);
    const nextBookmarked = !targetPost.is_bookmarked;

    setPosts((prev) =>
      prev.map((post) =>
        post.id === targetPost.id
          ? { ...post, is_bookmarked: nextBookmarked }
          : post
      )
    );
    onBookmarkChange?.(targetPost, nextBookmarked);

    const supabase = createClient();
    const { error } = await performToggleBookmark(
      supabase,
      targetPost.id,
      currentUserId,
      targetPost.is_bookmarked
    );

    if (error) {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === targetPost.id
            ? { ...post, is_bookmarked: targetPost.is_bookmarked }
            : post
        )
      );
      onBookmarkChange?.(targetPost, targetPost.is_bookmarked);
      setFeedback("No se pudo actualizar tus guardados.");
    }
  }

  async function editPost(
    targetPost: PostWithMeta,
    newContent: string
  ): Promise<boolean> {
    if (!currentUserId || !targetPost.is_owner) return false;

    const supabase = createClient();
    const { editedAt, error } = await performEditPost(
      supabase,
      targetPost.id,
      currentUserId,
      newContent
    );

    if (error || !editedAt) {
      setFeedback("No se pudo editar la publicación.");
      return false;
    }

    setPosts((prev) =>
      prev.map((post) =>
        post.id === targetPost.id
          ? { ...post, content: newContent, edited_at: editedAt }
          : post
      )
    );
    return true;
  }

  async function deletePost(targetPost: PostWithMeta) {
    if (!currentUserId || !targetPost.is_owner) return;

    const supabase = createClient();
    const { error } = await performDeletePost(
      supabase,
      targetPost,
      currentUserId
    );

    if (error) {
      setFeedback("No se pudo borrar la publicación.");
      return;
    }

    setPosts((prev) => prev.filter((p) => p.id !== targetPost.id));
  }

  async function togglePin(targetPost: PostWithMeta) {
    if (!currentUserId || !targetPost.is_owner || targetPost.is_anonymous) {
      return;
    }

    const currentlyPinned = pinnedPostId === targetPost.id;
    const supabase = createClient();
    const { nextPinnedId, error } = await performTogglePinPost(
      supabase,
      currentUserId,
      targetPost.id,
      currentlyPinned
    );

    if (error) {
      setFeedback("No se pudo actualizar el post fijado.");
      return;
    }

    onPinnedChange?.(nextPinnedId);
    setFeedback(
      nextPinnedId
        ? "Publicación fijada arriba de tu perfil."
        : "Publicación desfijada de tu perfil."
    );
  }

  return {
    toggleLike,
    toggleRetweet,
    toggleSalseo,
    toggleBookmark,
    editPost,
    deletePost,
    togglePin,
  };
}
