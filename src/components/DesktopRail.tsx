"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useFarcasterAuth } from "@/lib/farcaster-auth";
import AppIcon from "./AppIcon";
import TrendingCastList from "./TrendingCastList";

/**
 * Right-hand panel on wide screens (xl+): what to do next, in the order of
 * the three rooms. Grow (continue learning), Keep (notes), Share (Hypersnap).
 */

interface Progress {
  plan?: { modules?: Array<{ id: string; title: string }> };
  completed_ids?: string[];
  streak?: { currentStreak?: number };
}

const cardStyle: React.CSSProperties = {
  display: "block",
  padding: "14px 16px",
  borderRadius: 14,
  border: "1px solid var(--border)",
  background: "var(--surface)",
  color: "inherit",
  textDecoration: "none",
};

const labelStyle: React.CSSProperties = {
  margin: "0 0 8px",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "var(--muted-on-dark)",
};

function ContinueLearning() {
  const { fid } = useFarcasterAuth();
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    if (!fid) return;
    let active = true;
    fetch(`/api/learning-progress?fid=${fid}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((value) => active && setProgress(value))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fid]);

  const modules = progress?.plan?.modules ?? [];
  const done = new Set(progress?.completed_ids ?? []);
  const next = modules.find((m) => !done.has(m.id));
  const percent = modules.length
    ? Math.round((done.size / modules.length) * 100)
    : 0;
  const streak = progress?.streak?.currentStreak ?? 0;

  return (
    <Link
      href={modules.length ? "/learn?tab=plan" : "/learn?tab=catalog"}
      className="hh-lift"
      style={cardStyle}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          color: "var(--accent)",
          marginBottom: 8,
        }}
      >
        <AppIcon name="learn" className="w-4 h-4" />
        <span style={{ fontSize: 13, fontWeight: 700 }}>Continue learning</span>
      </div>
      <p
        style={{
          margin: 0,
          fontSize: 14,
          lineHeight: 1.5,
          color: "var(--text-on-dark)",
        }}
      >
        {next
          ? next.title
          : modules.length
            ? "Path complete. Pick what's next."
            : "Find a course that fits you."}
      </p>
      {modules.length > 0 && (
        <div
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Learning path progress"
          style={{
            height: 5,
            marginTop: 12,
            borderRadius: 99,
            overflow: "hidden",
            background: "var(--border)",
          }}
        >
          <div
            className="hh-progress-fill"
            style={{
              height: "100%",
              width: `${percent}%`,
              borderRadius: 99,
              background: "var(--accent)",
            }}
          />
        </div>
      )}
      <p
        style={{
          margin: "8px 0 0",
          fontSize: 12,
          color: "var(--muted-on-dark)",
        }}
      >
        {modules.length
          ? `${percent}% complete`
          : "Short lessons in plain English"}
        {streak > 0 ? ` · ${streak}-day streak` : ""}
      </p>
    </Link>
  );
}

export default function DesktopRail({
  showFeedLink = true,
  top = 16,
}: {
  showFeedLink?: boolean;
  top?: number;
}) {
  return (
    <aside
      className="hidden xl:flex hh-desktop-rail"
      aria-label="What's next"
      style={{
        width: 300,
        flexShrink: 0,
        flexDirection: "column",
        gap: 22,
        position: "sticky",
        top,
        maxHeight: `calc(100vh - ${top + 16}px)`,
        overflowY: "auto",
        scrollbarWidth: "none",
        paddingBottom: 24,
      }}
    >
      <section className="hh-stagger">
        <p style={labelStyle}>Grow</p>
        <ContinueLearning />
      </section>

      <section className="hh-stagger">
        <p style={labelStyle}>Keep</p>
        <Link href="/notes" className="hh-lift" style={cardStyle}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 6,
              color: "var(--text-on-dark)",
            }}
          >
            <AppIcon name="knowledge" className="w-4 h-4" />
            <span style={{ fontSize: 13, fontWeight: 700 }}>Your notes</span>
          </div>
          <p
            style={{
              margin: 0,
              fontSize: 13,
              lineHeight: 1.5,
              color: "var(--muted-on-dark)",
            }}
          >
            Save what you learn as you go. Your ideas stay yours.
          </p>
        </Link>
      </section>

      <section className="hh-stagger">
        <TrendingCastList
          surface="rail"
          limit={3}
          title="On Hypersnap now"
          showFeedLink={showFeedLink}
        />
      </section>
    </aside>
  );
}
