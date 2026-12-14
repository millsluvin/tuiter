"use client";

import Link from "next/link";
import { Fragment } from "react";

interface MentionTextProps {
  text: string;
}

const MENTION_REGEX = /(@[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)/g;

export function MentionText({ text }: MentionTextProps) {
  if (!text) return null;

  const parts = text.split(MENTION_REGEX);

  return (
    <>
      {parts.map((part, index) => {
        if (
          part.startsWith("@") &&
          part.length > 1 &&
          /^@[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(part)
        ) {
          const handle = part.slice(1);
          return (
            <Link
              key={`${handle}-${index}`}
              href={`/u/${encodeURIComponent(handle)}`}
              onClick={(e) => e.stopPropagation()}
              className="font-medium text-[#1d9bf0] hover:underline"
            >
              {part}
            </Link>
          );
        }

        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}
