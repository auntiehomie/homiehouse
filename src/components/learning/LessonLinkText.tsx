"use client";

import type { MouseEvent } from "react";
import { splitLessonLinks } from "@/lib/lesson-links";

function openLink(event: MouseEvent<HTMLAnchorElement>, href: string) {
  // Keep the tap from reaching the card deck, and open with window.open
  // because target="_blank" alone is blocked inside the mini-app webview.
  event.stopPropagation();
  event.preventDefault();
  try {
    window.open(href, "_blank", "noopener,noreferrer");
  } catch {
    window.location.href = href;
  }
}

/** Lesson text with any web addresses in it rendered as tappable links. */
export default function LessonLinkText({ text }: { text: string }) {
  return (
    <>
      {splitLessonLinks(text).map((part, i) =>
        part.type === "link" ? (
          <a
            key={i}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            onClick={(event) => openLink(event, part.href)}
            style={{
              color: "var(--accent)",
              textDecoration: "underline",
              textUnderlineOffset: 3,
              overflowWrap: "anywhere",
              fontWeight: 600,
            }}
          >
            {part.text}
          </a>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
