import CourseModes from "@/components/learning/CourseModes";
import { lessonHook, quickLesson } from "@/lib/quick-lesson";
import { withUtm } from "@/lib/share-links";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CURATED_CURRICULUM,
  catalogSection,
  getCuratedLesson,
  nextCuratedLesson,
} from "@/lib/curated-curriculum";

import { TOPIC_PATHS } from "@/lib/learn-topic-paths";
import { LEARN_QUIZ_LESSON_ID, LEARN_QUIZ_URL } from "@/lib/learn-quiz";
import StartNetworkStateCourse from "@/components/learning/StartNetworkStateCourse";
import CourseShareCallout from "@/components/learning/CourseShareCallout";
import CourseCompleteBanner from "@/components/learning/CourseCompleteBanner";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://homiehouse.app";

export function generateStaticParams() {
  return CURATED_CURRICULUM.map(({ module }) => ({ slug: module.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const lesson = getCuratedLesson(slug);
  if (!lesson) return {};
  const url = `${BASE_URL}/learn/library/${slug}`;
  const imageUrl = `${BASE_URL}/api/og/content?kind=learning%20course&title=${encodeURIComponent(lesson.module.title)}&description=${encodeURIComponent(lesson.module.description)}`;
  return {
    title: lesson.module.title,
    description: lesson.module.description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title: lesson.module.title,
      description: lesson.module.description,
      url,
      images: [imageUrl],
    },
    twitter: {
      card: "summary_large_image",
      title: lesson.module.title,
      description: lesson.module.description,
      images: [imageUrl],
    },
    other: {
      "fc:miniapp": JSON.stringify({
        version: "1",
        imageUrl,
        button: {
          title: "Read lesson",
          action: { type: "launch_miniapp", name: "HomieHouse", url },
        },
      }),
      "fc:frame": JSON.stringify({
        version: "1",
        imageUrl,
        button: {
          title: "Read lesson",
          action: { type: "launch_frame", name: "HomieHouse", url },
        },
      }),
    },
  };
}

export default async function PublicLessonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const lesson = getCuratedLesson(slug);
  if (!lesson) notFound();
  const next = nextCuratedLesson(slug);
  const relatedLessons = (lesson.relatedLessons ?? []).flatMap((id) => {
    const related = getCuratedLesson(id);
    return related ? [related] : [];
  });

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: lesson.module.title,
    description: lesson.module.description,
    url: `${BASE_URL}/learn/library/${slug}`,
    educationalLevel: lesson.module.difficulty,
    timeRequired: `PT${lesson.module.estimatedMinutes}M`,
    learningResourceType: "lesson",
    teaches: lesson.module.objectives,
    provider: { "@type": "Organization", name: "HomieHouse", url: BASE_URL },
  };

  const quizShareText = `Quick Learn Hub quiz: What permissions should an AI agent have?\n\n${withUtm(LEARN_QUIZ_URL, "quiz")}`;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <nav
        aria-label="Breadcrumb"
        className="mb-8 text-sm text-[var(--muted-on-dark)]"
      >
        <Link href="/learn/library" className="text-[var(--accent)]">
          Learning Library
        </Link>{" "}
        <span aria-hidden="true">/</span> {lesson.module.title}
      </nav>

      <article>
        <header>
          <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted-on-dark)]">
            <span>{lesson.module.difficulty}</span>
            <span aria-hidden="true">•</span>
            <span>{lesson.module.estimatedMinutes} minutes</span>
          </div>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
            {lesson.module.title}
          </h1>
          <p className="mt-5 text-lg leading-8 text-[var(--muted-on-dark)]">
            {lesson.module.description}
          </p>
          {lesson.module.tags.includes("network-states") && (
            <div className="mt-6">
              <StartNetworkStateCourse moduleId={lesson.module.id} />
            </div>
          )}
          <CourseShareCallout
            courseId={lesson.module.id}
            title={lesson.module.title}
            path={`/learn/library/${slug}`}
          />
        </header>

        <CourseModes
          courseId={lesson.module.id}
          title={lesson.module.title}
          minutes={lesson.module.estimatedMinutes}
          fullLesson={lesson}
          quickLesson={quickLesson(lesson)}
          options={{
            objectives: lesson.module.objectives,
            whyItMatters: lesson.module.whyItMatters,
            isNetworkState: lesson.module.tags.includes("network-states"),
            hook: lessonHook(lesson),
          }}
          quickOptions={{
            isNetworkState: lesson.module.tags.includes("network-states"),
            hook: lessonHook(lesson),
          }}
          quickExtra={
            <CourseShareCallout
              variant="compact"
              courseId={lesson.module.id}
              title={lesson.module.title}
              path={`/learn/library/${slug}`}
            />
          }
          summaryDisclaimer={
            lesson.module.tags.includes("network-states")
              ? "Proposals and critiques are attributed perspectives. Examples are fictional exercises; evaluate the reasoning without having to agree with an author."
              : "Educational content only, not individualized financial advice. Verify current information and never risk essential funds."
          }
          fullFinish={
            <div className="flex flex-col gap-3">
              <CourseCompleteBanner
                courseId={lesson.module.id}
                freeCourseIds={CURATED_CURRICULUM.map(
                  ({ module }) => module.id,
                )}
              />
              <p className="m-0 leading-7 text-[var(--muted-on-dark)]">
                {lesson.summary}
              </p>
              {next && (
                <Link
                  href={`/learn/library/${next.module.id}`}
                  className="rounded-xl border border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-5 py-3 text-[var(--text-on-dark)] no-underline"
                >
                  <span className="block text-xs font-bold uppercase tracking-[0.12em] text-[var(--accent)]">
                    Up next · {next.module.estimatedMinutes} min
                  </span>
                  <span className="mt-1 block font-semibold">
                    {next.module.title} →
                  </span>
                </Link>
              )}
              {!lesson.module.tags.includes("network-states") && (
                <Link
                  href="/learn?track=survival"
                  className="rounded-xl bg-[var(--accent)] px-5 py-3 text-center font-semibold text-white no-underline"
                >
                  Take the interactive track
                </Link>
              )}
              <p className="m-0 mt-1 text-sm font-semibold text-[var(--text-on-dark)]">
                Share this course
              </p>
              <CourseShareCallout
                variant="compact"
                courseId={lesson.module.id}
                title={lesson.module.title}
                path={`/learn/library/${slug}`}
              />
              <a
                href="#sources"
                className="text-center text-sm text-[var(--accent)]"
              >
                Sources and further reading ↓
              </a>
            </div>
          }
        />

        <section id="sources" className="mt-10">
          <h2 className="text-xl font-bold">Sources and further reading</h2>
          <ul className="mt-4 space-y-2">
            {lesson.sources.map((source) => (
              <li key={source.url}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--accent)] underline underline-offset-4"
                >
                  {source.label} ↗
                </a>
              </li>
            ))}
          </ul>
        </section>

        {relatedLessons.length > 0 && (
          <section className="mt-10" aria-labelledby="related-lessons-heading">
            <h2 id="related-lessons-heading" className="text-xl font-bold">
              Related lessons
            </h2>
            <ul className="mt-4 space-y-2">
              {relatedLessons.map((related) => (
                <li key={related.module.id}>
                  <Link
                    href={`/learn/library/${related.module.id}`}
                    className="text-[var(--accent)] underline underline-offset-4"
                  >
                    {related.module.title} · {related.module.difficulty}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-10">
          <Link
            href={TOPIC_PATHS[catalogSection(lesson.module.tags)]}
            className="text-[var(--accent)] underline underline-offset-4"
          >
            More free courses and reading on this topic
          </Link>
        </p>

        {slug === LEARN_QUIZ_LESSON_ID && (
          <footer className="mt-12 border-t border-[var(--border)] pt-8">
            <Link
              href={`/compose?text=${encodeURIComponent(quizShareText)}`}
              className="rounded-xl border border-[var(--border)] px-5 py-3 font-semibold text-[var(--text-on-dark)] no-underline"
            >
              Share a quiz
            </Link>
          </footer>
        )}
      </article>
    </main>
  );
}
