"use client";

import Link from "next/link";
import { trackEvent } from "@/lib/analytics-events";
import { TOPIC_PATHS } from "@/lib/learn-topic-paths";
import ProgressPanel from "./ProgressPanel";
import { useCourseProgress } from "./useCourseProgress";

export interface CourseCatalogItem {
  id: string;
  title: string;
  description: string;
  estimatedMinutes: number;
  difficulty: "beginner" | "intermediate" | "advanced";
  tags: string[];
  section?:
    "ai" | "safety" | "network" | "creator" | "defi" | "frontier" | "premium";
  href?: string;
  /** Recently added; shown in "Just added" and badged on its card. */
  isNew?: boolean;
}

export type CatalogTrack =
  "ai" | "finance" | "creator" | "decentralization" | "all";
export type CatalogLevel = "beginner" | "intermediate" | "advanced";

// First course for newcomers: short, beginner, public (no sign-in).
export const START_HERE_COURSE_ID = "wallet-basics";

const TRACKS: Array<{
  id: CatalogTrack;
  icon: string;
  title: string;
  summary: string;
}> = [
  {
    id: "ai",
    icon: "🤖",
    title: "AI",
    summary: "AI agents, language models, and the AI–crypto frontier.",
  },
  {
    id: "finance",
    icon: "💰",
    title: "Finance and DeFi",
    summary: "Tokens, decentralized finance, and on-chain systems.",
  },
  {
    id: "creator",
    icon: "🛠️",
    title: "Creator Economy",
    summary: "Zora, creator coins, and sustainable ways to build.",
  },
  {
    id: "decentralization",
    icon: "🌐",
    title: "Decentralization",
    summary:
      "Blockchains, wallets, nodes, post-quantum security, and decentralized social.",
  },
  {
    id: "all",
    icon: "✨",
    title: "All topics",
    summary: "Connect the ideas across the whole ecosystem.",
  },
];

const LEVELS: CatalogLevel[] = ["beginner", "intermediate", "advanced"];

export default function CourseCatalog({
  courses,
  onSelectPath,
}: {
  courses: CourseCatalogItem[];
  onSelectPath?: (track: CatalogTrack, level: CatalogLevel) => void;
}) {
  const startHere =
    courses.find((course) => course.id === START_HERE_COURSE_ID) ??
    courses.find((course) => course.difficulty === "beginner" && !course.href);
  const shelf = (course: CourseCatalogItem) =>
    course.section ??
    (course.tags.includes("ai")
      ? "ai"
      : course.tags.includes("network-states")
        ? "network"
        : "safety");
  const aiCourses = courses.filter((course) => shelf(course) === "ai");
  const safetyCourses = courses.filter((course) => shelf(course) === "safety");
  const networkCourses = courses.filter(
    (course) => shelf(course) === "network",
  );
  const creatorCourses = courses.filter(
    (course) => shelf(course) === "creator",
  );
  const defiCourses = courses.filter((course) => shelf(course) === "defi");
  const frontierCourses = courses.filter(
    (course) => shelf(course) === "frontier",
  );
  const newCourses = courses.filter((course) => course.isNew);
  const progress = useCourseProgress();
  // Suggestion order for "Up next": the start-here course, then new ones, then the rest.
  const freeCourses = courses.filter(
    (course) => !course.href && course.section !== "premium",
  );
  const suggestionOrder = [
    ...freeCourses.filter((course) => course.id === startHere?.id),
    ...freeCourses.filter(
      (course) => course.id !== startHere?.id && course.isNew,
    ),
    ...freeCourses.filter(
      (course) => course.id !== startHere?.id && !course.isNew,
    ),
  ];
  const hasProgress =
    Object.keys(progress.done).length > 0 || !!progress.lastId;
  const premiumCourses = courses.filter(
    (course) => course.section === "premium",
  );

  const renderCourses = (
    title: string,
    items: CourseCatalogItem[],
    blurb = "start any course on its own",
    topicHref?: string,
  ) =>
    items.length > 0 && (
      <section aria-label={title} className="mt-10">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-on-dark)]">
              {title}
            </h2>
            <p className="mt-1 text-sm text-[var(--muted-on-dark)]">
              {items.length} {items.length === 1 ? "course" : "courses"} ·{" "}
              {blurb}
            </p>
          </div>
          {topicHref && (
            <Link
              href={topicHref}
              aria-label={`About this topic: ${title}`}
              className="shrink-0 text-sm font-semibold text-[var(--accent)]"
            >
              About this topic →
            </Link>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((course) => (
            <Link
              key={course.id}
              href={course.href ?? `/learn/library/${course.id}`}
              className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 no-underline transition hover:border-[var(--accent)]"
            >
              <div className="flex items-center justify-between gap-3 text-xs capitalize text-[var(--muted-on-dark)]">
                <span className="flex items-center gap-2">
                  {progress.done[course.id] && (
                    <span className="rounded-full border border-[var(--accent)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--accent)]">
                      ✓ Done
                    </span>
                  )}
                  {course.isNew && !progress.done[course.id] && (
                    <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                      New
                    </span>
                  )}
                  {course.difficulty}
                </span>
                <span>{course.estimatedMinutes} min</span>
              </div>
              <h3 className="mt-3 font-bold leading-snug text-[var(--text-on-dark)] group-hover:text-[var(--accent)]">
                {course.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-[var(--muted-on-dark)]">
                {course.description}
              </p>
              <span className="mt-4 block text-sm font-semibold text-[var(--accent)]">
                {progress.done[course.id]
                  ? `Review · best ${progress.done[course.id].score}/${progress.done[course.id].total}`
                  : "Open course"}{" "}
                →
              </span>
            </Link>
          ))}
        </div>
      </section>
    );

  return (
    <div className="hh-learn-panel mx-auto w-full px-4 py-6 sm:px-6">
      <header className="max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
          Homiehouse Learning Hub
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[var(--text-on-dark)] sm:text-4xl">
          Course Catalog
        </h1>
        <p className="mt-3 leading-7 text-[var(--muted-on-dark)]">
          Choose a standalone course, or build an interactive path at the level
          that fits you.
        </p>
      </header>

      <ProgressPanel courses={suggestionOrder} progress={progress} />

      {/* One obvious first step before the 18 path/level choices; the progress panel takes over once someone starts. */}
      {startHere && !hasProgress && (
        <section
          aria-labelledby="start-here-heading"
          className="mt-6 max-w-3xl rounded-2xl border border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))] p-5"
        >
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--accent)]">
            New here? Start with this
          </p>
          <h2
            id="start-here-heading"
            className="mt-2 text-xl font-bold text-[var(--text-on-dark)]"
          >
            {startHere.title}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted-on-dark)]">
            {startHere.description}
          </p>
          <p className="mt-2 text-xs text-[var(--muted-on-dark)]">
            Beginner · {startHere.estimatedMinutes} min · swipeable cards + a
            short quiz · no sign-in needed
          </p>
          <Link
            href={startHere.href ?? `/learn/library/${startHere.id}`}
            onClick={() =>
              trackEvent("join_cta_clicked", {
                surface: "learn",
                action: "start_here",
              })
            }
            className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[var(--accent)] px-5 font-semibold text-white no-underline"
          >
            Start the course →
          </Link>
        </section>
      )}

      <section aria-labelledby="interactive-paths-heading" className="mt-8">
        <div className="mb-4">
          <h2
            id="interactive-paths-heading"
            className="text-xl font-bold text-[var(--text-on-dark)]"
          >
            Interactive paths
          </h2>
          <p className="mt-1 text-sm text-[var(--muted-on-dark)]">
            Pick a topic and level. You can personalize the path before
            starting.
          </p>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {TRACKS.map((track) => (
            <article
              key={track.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="flex gap-3">
                <span aria-hidden="true" className="text-2xl">
                  {track.icon}
                </span>
                <div>
                  <h3 className="font-bold text-[var(--text-on-dark)]">
                    {track.title}
                  </h3>
                  <p className="mt-1 text-sm leading-5 text-[var(--muted-on-dark)]">
                    {track.summary}
                  </p>
                </div>
              </div>
              <div
                className="mt-4 flex flex-wrap gap-2"
                aria-label={`${track.title} learning levels`}
              >
                {LEVELS.map((level) =>
                  onSelectPath ? (
                    <button
                      key={level}
                      type="button"
                      onClick={() => onSelectPath(track.id, level)}
                      className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold capitalize text-[var(--text-on-dark)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      {level}
                    </button>
                  ) : (
                    <Link
                      key={level}
                      href={`/learn?tab=plan&start=path&track=${track.id}&level=${level}`}
                      className="inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3 text-sm font-semibold capitalize text-[var(--text-on-dark)] no-underline transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      {level}
                    </Link>
                  ),
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {renderCourses(
        "Just added",
        newCourses,
        "free, beginner-friendly, about 12 minutes each",
      )}
      {renderCourses(
        "AI and agentic economy",
        aiCourses,
        undefined,
        TOPIC_PATHS.ai,
      )}
      {renderCourses(
        "Post-quantum and decentralized social",
        frontierCourses,
        undefined,
        TOPIC_PATHS.frontier,
      )}
      {renderCourses(
        "Creator economy",
        creatorCourses,
        undefined,
        TOPIC_PATHS.creator,
      )}
      {renderCourses("DeFi basics", defiCourses, undefined, TOPIC_PATHS.defi)}
      {renderCourses(
        "Crypto safety",
        safetyCourses,
        undefined,
        TOPIC_PATHS.safety,
      )}
      {renderCourses(
        "Network States: proposal and counterpoints",
        networkCourses,
        undefined,
        TOPIC_PATHS.network,
      )}
      {renderCourses("Premium courses", premiumCourses)}
    </div>
  );
}
