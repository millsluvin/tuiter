import type { PostWithMeta } from "@/types/database";

const MAX_CACHED_POSTS = 150;
const postCache = new Map<string, PostWithMeta>();

export function primePostCache(post: PostWithMeta | null | undefined): void {
  if (typeof window === "undefined" || !post?.id) return;

  if (postCache.has(post.id)) {
    postCache.delete(post.id);
  }
  postCache.set(post.id, post);

  if (postCache.size > MAX_CACHED_POSTS) {
    const oldestKey = postCache.keys().next().value;
    if (oldestKey) {
      postCache.delete(oldestKey);
    }
  }
}

export function primePostCacheList(posts: PostWithMeta[]): void {
  if (typeof window === "undefined" || !Array.isArray(posts)) return;
  for (const post of posts) {
    primePostCache(post);
  }
}

export function getCachedPost(postId: string | undefined): PostWithMeta | null {
  if (typeof window === "undefined" || !postId) return null;
  return postCache.get(postId) ?? null;
}
