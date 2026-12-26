"use client";

import type { ReactNode } from "react";
import LessonWalkthrough from "@/components/learning/LessonWalkthrough";
import LessonIllustration from "@/components/learning/LessonIllustration";
import LessonLinkText from "@/components/learning/LessonLinkText";
import type { LessonScene } from "@/lib/lesson-scene";
import type {
  LessonContent,
  LessonQuizQuestion as QuizQuestion,
} from "@/lib/lesson-client-cache";

/** Card bodies shared by every lesson deck. */

export function CardBody({ children }: { children: ReactNode }) {
  return (
    <div
      className="hh-lesson-card-scroll"
      style={{
        flex: 1,
        overflowY: "auto",
        WebkitOverflowScrolling: "touch" as any,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        className="hh-lesson-card-body"
        style={{
          padding: "20px 20px 24px",
          display: "flex",
          flexDirection: "column",
          gap: 18,
          width: "100%",
          alignSelf: "center",
          boxSizing: "border-box" as any,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function IntroCard({
  content,
  lesson,
}: {
  content: string;
  lesson?: LessonContent | null;
}) {
  return (
    <CardBody>
      <div
        style={{
          padding: "20px",
          borderRadius: 16,
          background: "linear-gradient(135deg, #1e1b4b 0%, #1a1a2e 100%)",
          border: "1px solid #3730a3",
        }}
      >
        <p
          style={{ fontSize: 15, color: "#e0e7ff", margin: 0, lineHeight: 1.6 }}
        >
          {content}
        </p>
      </div>
      <LessonIllustration text={content} />
      {lesson && <LessonWalkthrough lesson={lesson} />}
    </CardBody>
  );
}

export function WhyCard({ content }: { content: string }) {
  return (
    <CardBody>
      <div
        style={{
          padding: "20px 18px",
          borderRadius: 16,
          background: "var(--bg-dark)",
          borderLeft: "4px solid var(--accent)",
        }}
      >
        <p
          style={{
            fontSize: 15,
            color: "var(--text-on-dark)",
            margin: 0,
            lineHeight: 1.6,
            fontStyle: "italic",
          }}
        >
          💡 {content}
        </p>
      </div>
      <LessonIllustration text={content} />
    </CardBody>
  );
}

export function ConceptCard({
  title,
  explanation,
  analogy,
  part,
  isAnalogy,
  visual,
}: {
  title: string;
  explanation: string;
  analogy?: string;
  part: number;
  isAnalogy?: boolean;
  visual?: LessonScene;
}) {
  if (isAnalogy) {
    return (
      <CardBody>
        <p
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: "var(--accent)",
            margin: 0,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          {title}
        </p>
        <div
          style={{
            padding: "20px",
            borderRadius: 16,
            background: "rgba(99,102,241,0.1)",
            border: "1px solid rgba(99,102,241,0.25)",
          }}
        >
          <p
            style={{
              fontSize: 14,
              color: "var(--muted-on-dark)",
              margin: "0 0 10px",
              fontWeight: 600,
            }}
          >
            Think of it this way…
          </p>
          <p
            style={{
              fontSize: 15,
              color: "#c7d2fe",
              margin: 0,
              lineHeight: 1.6,
              fontStyle: "italic",
            }}
          >
            🔁 {analogy ?? "No analogy provided."}
          </p>
        </div>
        <LessonIllustration text={`${title} ${analogy ?? ""}`} />
      </CardBody>
    );
  }

  if (part === 1) {
    return (
      <CardBody>
        <h2
          style={{
            fontSize: 19,
            fontWeight: 800,
            color: "var(--text-on-dark)",
            margin: 0,
            lineHeight: 1.3,
          }}
        >
          {title}
        </h2>
        <p
          style={{
            fontSize: 15,
            color: "var(--text-on-dark)",
            margin: 0,
            lineHeight: 1.6,
          }}
        >
          {explanation}
        </p>
        <LessonIllustration text={`${title} ${explanation}`} visual={visual} />
      </CardBody>
    );
  }

  return (
    <CardBody>
      <p
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: "var(--accent)",
          margin: 0,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        {title} — continued
      </p>
      <p
        style={{
          fontSize: 15,
          color: "var(--text-on-dark)",
          margin: 0,
          lineHeight: 1.6,
        }}
      >
        {explanation}
      </p>
      <LessonIllustration text={`${title} ${explanation}`} visual={visual} />
    </CardBody>
  );
}

export function ExampleCard({ content }: { content: string }) {
  return (
    <CardBody>
      <div
        style={{
          padding: "20px",
          borderRadius: 16,
          background: "var(--surface)",
          border: "1px solid var(--border)",
        }}
      >
        <p
          style={{
            fontSize: 15,
            color: "var(--text-on-dark)",
            margin: 0,
            lineHeight: 1.6,
          }}
        >
          {content}
        </p>
      </div>
      <LessonIllustration text={content} />
    </CardBody>
  );
}

export function ActionsCard({ items }: { items: string[] }) {
  return (
    <CardBody>
      <p style={{ fontSize: 14, color: "var(--muted-on-dark)", margin: 0 }}>
        Put this knowledge to work right now:
      </p>
      {items.map((action, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            gap: 14,
            alignItems: "flex-start",
            padding: "16px",
            borderRadius: 14,
            background: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          <span
            style={{
              flexShrink: 0,
              width: 28,
              height: 28,
              borderRadius: "50%",
              background: "var(--accent)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 12,
              fontWeight: 800,
              marginTop: 1,
            }}
          >
            {i + 1}
          </span>
          <span
            style={{
              fontSize: 15,
              color: "var(--text-on-dark)",
              lineHeight: 1.7,
            }}
          >
            <LessonLinkText text={action} />
          </span>
        </div>
      ))}
      <LessonIllustration text={items.join(" ")} />
    </CardBody>
  );
}

export function SummaryCard({
  content,
  onShare,
  isNetworkState = false,
  disclaimer,
}: {
  content: string;
  onShare?: () => void;
  isNetworkState?: boolean;
  disclaimer?: string;
}) {
  return (
    <CardBody>
      <div
        style={{
          padding: "20px",
          borderRadius: 16,
          background: "var(--surface)",
          border: "1px solid var(--border)",
        }}
      >
        <p
          style={{
            fontSize: 15,
            color: "var(--text-on-dark)",
            margin: 0,
            lineHeight: 1.6,
          }}
        >
          {content}
        </p>
      </div>
      <LessonIllustration text={content} />
      {onShare && (
        <button
          onClick={onShare}
          style={{
            width: "100%",
            padding: "13px 16px",
            borderRadius: 12,
            background: "rgba(99,102,241,0.12)",
            border: "1px solid rgba(99,102,241,0.3)",
            color: "#c7d2fe",
            fontSize: 14,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Share what clicked to your feed →
        </button>
      )}
      <div
        style={{
          padding: "12px 14px",
          borderRadius: 12,
          background: "rgba(99,102,241,0.08)",
          border: "1px solid rgba(99,102,241,0.15)",
        }}
      >
        <p
          style={{
            fontSize: 12,
            color: "var(--muted-on-dark)",
            margin: 0,
            lineHeight: 1.6,
          }}
        >
          {disclaimer ??
            (isNetworkState
              ? "Source-linked course content. Compare the proposal with its counterpoints using Course sources above. Classroom examples are fictional; agreement with an author is not required."
              : "🤖 AI-generated content by Claude (Anthropic). Cross-reference with ethereum.org, Uniswap docs, or the /defi and /web3 communities. Not financial advice.")}
        </p>
      </div>
    </CardBody>
  );
}

export function QuizCard({
  question,
  qIndex,
  total,
  selected,
  checked,
  onSelect,
  onCheck,
  heading,
}: {
  /** Replaces "Question N of M", e.g. for the opening question. */
  heading?: string;
  question: QuizQuestion;
  qIndex: number;
  total: number;
  selected: number | null;
  checked: boolean;
  onSelect: (i: number) => void;
  onCheck: () => void;
}) {
  const correct = question.correctIndex;

  return (
    <CardBody>
      <p
        style={{
          fontSize: 12,
          color: "var(--muted-on-dark)",
          margin: 0,
          fontWeight: 600,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
        }}
      >
        {heading ?? `Question ${qIndex + 1} of ${total}`}
      </p>
      <p
        style={{
          fontSize: 18,
          fontWeight: 700,
          color: "var(--text-on-dark)",
          margin: 0,
          lineHeight: 1.5,
        }}
      >
        {question.question}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {question.options.map((opt, oi) => {
          let border = "2px solid var(--border)";
          let bg = "var(--bg-dark)";
          let color = "var(--text-on-dark)";
          if (checked) {
            if (oi === correct) {
              border = "2px solid #22c55e";
              bg = "rgba(34,197,94,0.1)";
              color = "#86efac";
            } else if (oi === selected) {
              border = "2px solid #ef4444";
              bg = "rgba(239,68,68,0.08)";
              color = "#fca5a5";
            } else {
              border = "2px solid transparent";
              color = "var(--muted-on-dark)";
            }
          } else if (selected === oi) {
            border = "2px solid var(--accent)";
            bg = "rgba(99,102,241,0.1)";
            color = "var(--accent)";
          }

          return (
            <button
              key={oi}
              onClick={() => !checked && onSelect(oi)}
              style={{
                width: "100%",
                textAlign: "left",
                padding: "14px 16px",
                borderRadius: 12,
                border,
                background: bg,
                color,
                fontSize: 15,
                lineHeight: 1.5,
                cursor: checked ? "default" : "pointer",
                transition: "all 0.12s",
                fontWeight: selected === oi ? 600 : 400,
              }}
            >
              <span
                style={{
                  fontWeight: 700,
                  marginRight: 10,
                  fontSize: 13,
                  opacity: 0.6,
                }}
              >
                {["A", "B", "C", "D"][oi]}
              </span>
              {opt}
            </button>
          );
        })}
      </div>

      {/* The result + explanation now render in the fixed footer (renderQuizResultCard)
          so they're never clipped by the Next button. */}

      {!checked && selected !== null && (
        <button
          onClick={onCheck}
          style={{
            width: "100%",
            padding: "14px",
            borderRadius: 12,
            border: "none",
            background: "linear-gradient(180deg, #6366f1 0%, #4f46e5 100%)",
            color: "#fff",
            fontSize: 15,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Check Answer
        </button>
      )}
    </CardBody>
  );
}

export function ObjectivesCard({ items }: { items: string[] }) {
  return (
    <CardBody>
      <h2
        style={{
          fontSize: 19,
          fontWeight: 800,
          color: "var(--text-on-dark)",
          margin: 0,
          lineHeight: 1.3,
        }}
      >
        What you will learn
      </h2>
      <ul
        style={{
          listStyle: "none",
          padding: 0,
          margin: 0,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        {items.map((item) => (
          <li
            key={item}
            style={{
              display: "flex",
              gap: 12,
              fontSize: 15,
              lineHeight: 1.6,
              color: "var(--text-on-dark)",
            }}
          >
            <span
              aria-hidden="true"
              style={{ color: "var(--accent)", fontWeight: 800 }}
            >
              ✓
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </CardBody>
  );
}
