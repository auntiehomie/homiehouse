"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { trackEvent } from "@/lib/analytics-events";
import { withUtm, type ShareSource } from "@/lib/share-links";

/**
 * "Share this course" callout. Native share sheet where the device has one,
 * otherwise copy link; plus a cast composer. Every link carries UTM tags so
 * Vercel Analytics shows which shares bring people in.
 */
export default function CourseShareCallout({
  courseId,
  title,
  path,
  variant = "banner",
  free = true,
}: {
  courseId: string;
  title: string;
  /** Path of the course page, e.g. /learn/library/wallet-basics */
  path: string;
  variant?: "banner" | "compact";
  /** Pro courses are not free, so the pitch changes. */
  free?: boolean;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  const link = (source: ShareSource) => {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://homiehouse.lol";
    return withUtm(`${origin}${path}`, "course", { source, content: courseId });
  };

  const shareSheet = async () => {
    const url = link("share_sheet");
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          title,
          text: `${free ? "Free course" : "Course"} on HomieHouse: ${title}`,
          url,
        });
        trackEvent("link_shared", {
          kind: "course",
          method: "share_sheet",
          course: courseId,
        });
      } catch {
        /* dismissed */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(link("copy_link"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      trackEvent("link_shared", {
        kind: "course",
        method: "copy_link",
        course: courseId,
      });
    } catch {
      /* clipboard blocked */
    }
  };

  const cast = () => {
    const text = `I’m learning on HomieHouse: ${title}\n\n${link("farcaster")}\n\n#HomieHouseLearning #StayInTheGame`;
    trackEvent("link_shared", {
      kind: "course",
      method: "compose",
      course: courseId,
    });
    router.push(
      `/compose?text=${encodeURIComponent(text)}&returnTo=${encodeURIComponent(path)}`,
    );
  };

  const buttons = (
    <div className="flex gap-2">
      <button
        type="button"
        onClick={cast}
        className="min-h-[44px] flex-1 rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white"
      >
        Cast it
      </button>
      <button
        type="button"
        onClick={shareSheet}
        className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text-on-dark)]"
        aria-live="polite"
      >
        {copied ? "Link copied ✓" : "Share link"}
      </button>
    </div>
  );

  if (variant === "compact") return buttons;

  return (
    <aside
      aria-label="Share this course"
      className="mt-6 rounded-2xl border border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] p-4"
    >
      <p className="m-0 text-sm font-bold text-[var(--text-on-dark)]">
        Know someone who should take this?
      </p>
      <p className="mb-3 mt-1 text-sm leading-6 text-[var(--muted-on-dark)]">
        {free ? "It’s free and takes a few minutes. " : ""}Send it to a friend
        or cast it to your feed.
      </p>
      {buttons}
    </aside>
  );
}
