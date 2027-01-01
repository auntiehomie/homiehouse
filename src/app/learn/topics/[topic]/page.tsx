import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  LEARN_TOPICS,
  getLearnTopic,
  topicCourses,
  topicReadings,
} from "@/lib/learn-topics";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://homiehouse.app";

type Props = { params: Promise<{ topic: string }> };

export function generateStaticParams() {
  return LEARN_TOPICS.map(({ slug }) => ({ topic: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const topic = getLearnTopic((await params).topic);
  if (!topic) return {};
  const title = `${topic.title}: free courses and reading`;
  const url = `${BASE_URL}/learn/topics/${topic.slug}`;
  const image = `${BASE_URL}/api/og/content?kind=learning%20topic&title=${encodeURIComponent(topic.title)}&description=${encodeURIComponent(topic.description)}`;
  return {
    title,
    description: topic.description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      title,
      description: topic.description,
      url,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: topic.description,
      images: [image],
    },
  };
}

export default async function LearnTopicPage({ params }: Props) {
  const topic = getLearnTopic((await params).topic);
  if (!topic) notFound();
  const courses = topicCourses(topic);
  const readings = topicReadings(topic);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: topic.title,
    description: topic.description,
    url: `${BASE_URL}/learn/topics/${topic.slug}`,
    hasPart: courses.map((course) => ({
      "@type": "LearningResource",
      name: course.title,
      url: `${BASE_URL}/learn/library/${course.id}`,
      educationalLevel: course.difficulty,
      timeRequired: `PT${course.estimatedMinutes}M`,
    })),
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Link href="/learn/library" className="text-[var(--accent)]">
        ← Course Catalog
      </Link>
      <header className="mt-6 max-w-3xl">
        <p className="text-sm font-semibold text-[var(--accent)]">
          {topic.title} · Free, no account needed
        </p>
        <h1 className="mt-3 text-4xl font-bold sm:text-5xl">{topic.heading}</h1>
        <p className="mt-5 text-lg leading-8 text-[var(--muted-on-dark)]">
          {topic.description}
        </p>
      </header>

      <section aria-labelledby="topic-courses" className="mt-10">
        <h2 id="topic-courses" className="text-2xl font-bold">
          Start with a course
        </h2>
        <ol className="mt-5 grid list-none gap-5 p-0 md:grid-cols-2">
          {courses.map((course) => (
            <li
              key={course.id}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6"
            >
              <p className="text-sm text-[var(--muted-on-dark)]">
                <span className="capitalize">{course.difficulty}</span> ·{" "}
                {course.estimatedMinutes} min
              </p>
              <h3 className="mt-3 text-xl font-bold">
                <Link
                  href={`/learn/library/${course.id}`}
                  className="text-[var(--text-on-dark)] underline decoration-[var(--accent)] underline-offset-4"
                >
                  {course.title}
                </Link>
              </h3>
              <p className="mt-3 leading-7 text-[var(--muted-on-dark)]">
                {course.description}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="topic-reading" className="mt-12 max-w-3xl">
        <h2 id="topic-reading" className="text-2xl font-bold">
          Then read the sources
        </h2>
        <p className="mt-2 text-sm text-[var(--muted-on-dark)]">
          Picked from the HomieHouse knowledge base. Each link opens the
          original.
        </p>
        <ul className="mt-5 list-none space-y-5 p-0">
          {readings.map((reading) => (
            <li key={reading.id}>
              <a
                href={reading.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--accent)] underline underline-offset-4"
              >
                {reading.title} ↗
              </a>
              <p className="mt-1 leading-7 text-[var(--muted-on-dark)]">
                {reading.note}
              </p>
              <p className="text-sm text-[var(--muted-on-dark)]">
                {reading.source} ·{" "}
                <span className="capitalize">{reading.level}</span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <nav aria-labelledby="topic-more" className="mt-12">
        <h2 id="topic-more" className="text-2xl font-bold">
          Other topics
        </h2>
        <ul className="mt-4 flex list-none flex-wrap gap-3 p-0">
          {LEARN_TOPICS.filter(({ slug }) => slug !== topic.slug)
            .map(({ slug, title }) => ({
              href: `/learn/topics/${slug}`,
              title,
            }))
            .concat({ href: "/learn/network-states", title: "Network states" })
            .map(({ href, title }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border)] px-4 text-[var(--text-on-dark)] no-underline"
                >
                  {title}
                </Link>
              </li>
            ))}
        </ul>
      </nav>
    </main>
  );
}
