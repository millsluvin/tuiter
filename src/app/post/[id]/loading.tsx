"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, VenetianMask } from "lucide-react";
import { getCachedPost } from "@/lib/post-cache";
import { formatFullDate, getProfileDisplayName } from "@/lib/utils";
import type { PostWithMeta } from "@/types/database";
import { Avatar } from "@/components/Avatar";
import { MentionText } from "@/components/MentionText";
import { PageLoadingShell } from "@/components/PageLoadingShell";

export default function PostLoading() {
  const params = useParams<{ id?: string }>();
  const postId = typeof params?.id === "string" ? params.id : undefined;
  const [cachedPost] = useState<PostWithMeta | null>(() =>
    getCachedPost(postId)
  );

  if (cachedPost) {
    const authorDisplayName = cachedPost.is_anonymous
      ? "Confesión anónima"
      : getProfileDisplayName(cachedPost.author);

    return (
      <PageLoadingShell>
        <header className="sticky top-0 z-20 flex items-center gap-4 border-b border-zinc-800/80 bg-[#000000]/85 px-4 py-3 backdrop-blur-md md:border-[#2f3336]">
          <Link
            href="/"
            prefetch={true}
            aria-label="Volver al inicio"
            className="rounded-full p-2 text-[#e7e9ea] transition hover:bg-[#16181c]"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-lg font-extrabold tracking-tight text-white">
            Hilo
          </h1>
        </header>

        {/* Post principal mostrado al instante desde caché */}
        <article className="border-b border-zinc-800/80 px-4 py-4 md:border-[#2f3336]">
          <div className="flex items-center gap-3">
            {cachedPost.is_anonymous ? (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-purple-600/20 text-purple-300 ring-1 ring-purple-500/40">
                <VenetianMask className="h-6 w-6" />
              </div>
            ) : (
              <Avatar
                src={cachedPost.author.avatar_url}
                alt={authorDisplayName}
                size="lg"
              />
            )}
            <div>
              <p className="font-bold text-white">{authorDisplayName}</p>
              <p className="text-sm text-[#71767b]">
                {cachedPost.is_anonymous
                  ? "@anonimo"
                  : `@${cachedPost.author.username}`}
              </p>
            </div>
          </div>

          {cachedPost.content && (
            <p className="mt-4 whitespace-pre-wrap break-words text-[17px] leading-relaxed text-[#e7e9ea]">
              <MentionText text={cachedPost.content} />
            </p>
          )}

          {cachedPost.image_url && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-[#2f3336] bg-[#16181c]">
              <img
                src={cachedPost.image_url}
                alt={`Imagen publicada por ${authorDisplayName}`}
                className="max-h-[540px] w-full object-cover"
              />
            </div>
          )}

          <p className="mt-3 border-b border-[#2f3336] pb-3 text-xs text-[#71767b]">
            {formatFullDate(cachedPost.created_at)}
          </p>

          <div className="flex items-center gap-5 border-b border-[#2f3336] py-3 text-sm text-[#71767b]">
            <span>
              <strong className="text-white tabular-nums">
                {cachedPost.reply_count}
              </strong>{" "}
              respuestas
            </span>
            <span>
              <strong className="text-white tabular-nums">
                {cachedPost.retweets.length}
              </strong>{" "}
              retuits
            </span>
            <span>
              <strong className="text-white tabular-nums">
                {cachedPost.likes.length}
              </strong>{" "}
              me gusta
            </span>
          </div>
        </article>

        {/* Skeleton ligero solo para respuestas mientras cargan */}
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="flex gap-3 border-b border-zinc-800/80 px-4 py-3.5 md:border-[#2f3336]"
          >
            <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-zinc-800" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-32 animate-pulse rounded bg-zinc-800" />
              <div className="h-3.5 w-5/6 animate-pulse rounded bg-zinc-900" />
            </div>
          </div>
        ))}
      </PageLoadingShell>
    );
  }

  return (
    <PageLoadingShell>
      <div className="sticky top-0 z-20 flex items-center gap-4 border-b border-zinc-800/80 bg-[#000000]/85 px-4 py-3 backdrop-blur-md md:border-[#2f3336]">
        <div className="h-8 w-8 animate-pulse rounded-full bg-zinc-800" />
        <div className="h-5 w-16 animate-pulse rounded bg-zinc-800" />
      </div>

      <div className="border-b border-zinc-800/80 px-4 py-4 md:border-[#2f3336]">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 animate-pulse rounded-full bg-zinc-800" />
          <div className="space-y-2">
            <div className="h-4 w-32 animate-pulse rounded bg-zinc-800" />
            <div className="h-3 w-20 animate-pulse rounded bg-zinc-900" />
          </div>
        </div>
        <div className="mt-4 space-y-2.5">
          <div className="h-4 w-full animate-pulse rounded bg-zinc-900" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-900" />
        </div>
      </div>

      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="flex gap-3 border-b border-zinc-800/80 px-4 py-3.5 md:border-[#2f3336]"
        >
          <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-zinc-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-28 animate-pulse rounded bg-zinc-800" />
            <div className="h-3.5 w-full animate-pulse rounded bg-zinc-900" />
          </div>
        </div>
      ))}
    </PageLoadingShell>
  );
}
