"use client";

import LessonCardDeck from "@/components/learning/LessonCardDeck";
import CourseShareCallout from "@/components/learning/CourseShareCallout";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { fetchPremiumTrack } from "@/lib/pro-client";

interface PremiumModuleDetail {
  id: string;
  title: string;
  description: string;
  whyItMatters: string;
  objectives: string[];
  estimatedMinutes: number;
  difficulty: "intermediate" | "advanced";
  tags: string[];
  track: string;
  trackTitle?: string;
  trackEmoji?: string;
  // Phase 2: full lesson content
  concepts?: Array<{ title: string; explanation: string; analogy?: string }>;
  practicalExample?: string;
  quickActions?: string[];
  summary?: string;
  quiz?: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

const TRACK_NAMES: Record<string, { emoji: string; title: string }> = {
  defi: { emoji: "🏦", title: "Advanced DeFi" },
  trading: { emoji: "📊", title: "Trading Safety Pro" },
  creator: { emoji: "🎨", title: "Creator Economy" },
};

const DIFF_COLORS: Record<string, string> = {
  intermediate: "#f97316",
  advanced: "#a855f7",
};

function ModuleSkeleton() {
  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "24px 16px" }}>
      <div
        style={{
          width: "60%",
          height: 28,
          background: "var(--surface)",
          borderRadius: 8,
          marginBottom: 12,
          opacity: 0.5,
        }}
      />
      <div
        style={{
          width: "90%",
          height: 16,
          background: "var(--surface)",
          borderRadius: 8,
          marginBottom: 24,
          opacity: 0.3,
        }}
      />
      <div
        style={{
          height: 300,
          background: "var(--surface)",
          borderRadius: 14,
          opacity: 0.2,
        }}
      />
    </div>
  );
}

export default function PremiumModulePage() {
  const { moduleId } = useParams<{ moduleId: string }>();
  const router = useRouter();
  const [module, setModule] = useState<PremiumModuleDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [isPro, setIsPro] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    async function load() {
      try {
        const res = await fetchPremiumTrack(moduleId);
        const data = await res.json();
        if (mounted) {
          if (data.pro_required) {
            setIsPro(false);
            setModule(data.module);
          } else {
            setIsPro(data.unlocked === true);
            // Merge lesson content into module for rendering
            const enriched = data.module
              ? { ...data.module, ...data.lesson }
              : null;
            setModule(enriched);
          }
          if (!data.ok && data.error) setError(data.error);
        }
      } catch (err: any) {
        if (mounted) setError(err?.message ?? "Failed to load module");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [moduleId, revision]);

  const trackMeta = module?.track ? TRACK_NAMES[module.track] : null;
  const concepts = module?.concepts;

  if (loading) return <ModuleSkeleton />;

  if (error || !module) {
    return (
      <div
        style={{
          maxWidth: 720,
          margin: "0 auto",
          padding: "32px 16px",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: 40, marginBottom: 12 }}>📚</div>
        <h2
          style={{
            fontSize: 18,
            fontWeight: 700,
            color: "var(--text-on-dark)",
            margin: "0 0 8px",
          }}
        >
          {error ? "Unable to load lesson" : "Module Not Found"}
        </h2>
        <p
          style={{
            fontSize: 13,
            color: "var(--muted-on-dark)",
            margin: "0 0 16px",
          }}
        >
          {error || "We couldn't find this premium module."}
        </p>
        {error && (
          <button
            className="btn"
            onClick={() => setRevision((value) => value + 1)}
          >
            Retry access
          </button>
        )}
        <button
          onClick={() => router.push("/learn")}
          style={{
            padding: "10px 20px",
            borderRadius: 8,
            border: "none",
            background: "var(--accent)",
            color: "#fff",
            fontSize: 14,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          ← Back to Learning Hub
        </button>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "24px 16px 48px" }}>
      {/* Breadcrumb */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginBottom: 20,
          fontSize: 12,
          color: "var(--muted-on-dark)",
        }}
      >
        <button
          onClick={() => router.push("/learn")}
          style={{
            background: "none",
            border: "none",
            color: "var(--muted-on-dark)",
            cursor: "pointer",
            fontSize: 12,
            padding: 0,
          }}
        >
          Learning Hub
        </button>
        <span>›</span>
        <span style={{ color: "var(--text-on-dark)" }}>
          {trackMeta ? `${trackMeta.emoji} ${trackMeta.title}` : "Premium"}
        </span>
        <span>›</span>
        <span style={{ color: "var(--accent)", fontWeight: 600 }}>
          {module.title}
        </span>
      </div>

      {/* Module Header */}
      <div style={{ marginBottom: 24 }}>
        <h1
          style={{
            fontSize: 22,
            fontWeight: 700,
            color: "var(--text-on-dark)",
            margin: "0 0 8px",
            lineHeight: 1.3,
          }}
        >
          {module.title}
        </h1>
        <p
          style={{
            fontSize: 14,
            color: "var(--muted-on-dark)",
            margin: "0 0 12px",
            lineHeight: 1.6,
          }}
        >
          {module.description}
        </p>
        <div
          style={{
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <span
            style={{
              fontSize: 11,
              padding: "3px 8px",
              borderRadius: 6,
              fontWeight: 700,
              background: "rgba(255,255,255,0.05)",
              color: DIFF_COLORS[module.difficulty] ?? "var(--accent)",
              textTransform: "capitalize",
            }}
          >
            {module.difficulty}
          </span>
          <span style={{ fontSize: 11, color: "var(--muted-on-dark)" }}>
            ⏱ {module.estimatedMinutes} min
          </span>
          {module.tags.map((tag) => (
            <span
              key={tag}
              style={{
                fontSize: 10,
                padding: "2px 8px",
                borderRadius: 4,
                background: "rgba(255,255,255,0.04)",
                color: "var(--muted-on-dark)",
              }}
            >
              {tag}
            </span>
          ))}
        </div>
        <CourseShareCallout
          courseId={module.id}
          title={module.title}
          path={`/learn/premium/${module.id}`}
          free={false}
        />
      </div>

      {/* Pro Gate Warning */}
      {!isPro && (
        <div
          style={{
            background:
              "linear-gradient(135deg, rgba(232,119,34,0.15), rgba(232,119,34,0.05))",
            border: "1px solid rgba(232,119,34,0.4)",
            borderRadius: 14,
            padding: "20px 24px",
            marginBottom: 24,
          }}
        >
          <div
            style={{
              fontSize: 16,
              fontWeight: 700,
              color: "var(--accent)",
              marginBottom: 8,
            }}
          >
            🔒 This is Premium Content
          </div>
          <p
            style={{
              fontSize: 13,
              color: "var(--muted-on-dark)",
              margin: "0 0 16px",
              lineHeight: 1.6,
            }}
          >
            Upgrade to HomieHouse Pro to access this module and 11 more
            expert-built lessons on DeFi, trading safety, and the creator
            economy.
          </p>
          <button
            onClick={() => router.push("/pro")}
            style={{
              padding: "10px 24px",
              borderRadius: 8,
              border: "none",
              background: "var(--accent)",
              color: "#fff",
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Upgrade to Pro →
          </button>
        </div>
      )}

      {/* Why It Matters — always visible as teaser */}
      <Section title="💡 Why It Matters" icon={null}>
        <p
          style={{
            fontSize: 14,
            color: "var(--text-on-dark)",
            lineHeight: 1.7,
            margin: 0,
          }}
        >
          {module.whyItMatters}
        </p>
      </Section>

      {/* Learning Objectives — always visible */}
      <Section title="🎯 What You'll Learn" icon={null}>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {module.objectives.map((obj, i) => (
            <li
              key={i}
              style={{
                fontSize: 14,
                color: "var(--text-on-dark)",
                lineHeight: 1.7,
                marginBottom: i < module.objectives.length - 1 ? 8 : 0,
              }}
            >
              {obj}
            </li>
          ))}
        </ul>
      </Section>

      {/* Lesson — Pro only. Same swipeable cards and quiz as every other course. */}
      {isPro && concepts?.length ? (
        <LessonCardDeck
          deckId={`premium:${module.id}`}
          title={module.title}
          lesson={{
            intro: module.description,
            concepts,
            practicalExample: module.practicalExample ?? "",
            quickActions: module.quickActions ?? [],
            summary: module.summary ?? "",
            quiz: module.quiz ?? [],
          }}
          options={{
            whyItMatters: module.whyItMatters,
            hook: module.quiz?.[0],
          }}
          summaryDisclaimer="Educational content only, not individualized financial advice. Verify current information and never risk essential funds."
          finish={
            <>
              <CourseShareCallout
                variant="compact"
                courseId={module.id}
                title={module.title}
                path={`/learn/premium/${module.id}`}
                free={false}
              />
              <button
                type="button"
                onClick={() => router.push("/learn")}
                style={{
                  minHeight: 48,
                  borderRadius: 14,
                  border: "none",
                  background: "var(--accent)",
                  color: "#fff",
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Back to Learn →
              </button>
            </>
          }
        />
      ) : null}

      {/* Bottom nav */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: 32,
          paddingTop: 16,
          borderTop: "1px solid var(--border)",
        }}
      >
        <button
          onClick={() => router.push("/learn")}
          style={{
            padding: "8px 16px",
            borderRadius: 8,
            border: "1px solid var(--border)",
            background: "transparent",
            color: "var(--text-on-dark)",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          ← All Tracks
        </button>
        {!isPro && (
          <button
            onClick={() => router.push("/pro")}
            style={{
              padding: "8px 18px",
              borderRadius: 8,
              border: "none",
              background: "var(--accent)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Unlock with Pro →
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string | null;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        background: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 14,
        padding: "20px",
        marginBottom: 16,
      }}
    >
      <h2
        style={{
          fontSize: 16,
          fontWeight: 700,
          color: "var(--text-on-dark)",
          margin: "0 0 14px",
        }}
      >
        {title}
      </h2>
      {children}
    </div>
  );
}
