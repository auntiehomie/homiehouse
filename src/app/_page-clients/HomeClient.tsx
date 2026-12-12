"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useFarcasterUser } from "@/hooks/useFarcasterUser";
import SignInButton from "@/components/SignInButton";
import HHLogo from "@/components/HHLogo";
import AuthenticatedHome from "@/components/AuthenticatedHome";
import TrendingCastList from "@/components/TrendingCastList";
import { trackEvent } from "@/lib/analytics-events";
import styles from "./HomeClient.module.css";

// ─── Static sample module (shows value before auth) ───────────────────────────

const SAMPLE_MODULE = {
  href: "/learn/library/wallet-basics",
  title: "Wallet Safety Before Your First Dollar",
  difficulty: "beginner" as const,
  minutes: 12,
  objectives: [
    "Explain what a wallet actually stores",
    "Protect a recovery phrase offline",
    "Separate a daily wallet from savings",
  ],
  preview:
    "A wallet does not hold coins like a leather wallet holds cash. It controls the keys that prove who you are online, so your first job is protecting those keys. It's the same skill that keeps your accounts, your audience and your work safe.",
};

const DIFF_COLOR: Record<string, string> = {
  beginner: "#22c55e",
  intermediate: "#f97316",
  advanced: "#a855f7",
};

// ─── Feature pillars (plain-English, no jargon) ──────────────────────────────

const PILLARS = [
  {
    icon: (
      <svg
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.75}
          d="M12 14l9-5-9-5-9 5 9 5z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.75}
          d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z"
        />
      </svg>
    ),
    title: "Learn: grow past the side hobby",
    desc: "Short, plain-English courses on the digital-first world: building a real community, the creator economy, wallets and recovery, decentralized social, and how AI tools work.",
    color: "#34d399",
    bg: "rgba(52,211,153,0.08)",
    border: "rgba(52,211,153,0.2)",
  },
  {
    icon: (
      <svg
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.75}
          d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
        />
      </svg>
    ),
    title: "Keep: notes and drafts that stay yours",
    desc: "Collect ideas and lessons in one place. Turn on your private vault and your notes are end-to-end encrypted: only you can read them, on all your devices.",
    color: "#f59e0b",
    bg: "rgba(245,158,11,0.08)",
    border: "rgba(245,158,11,0.2)",
  },
  {
    icon: (
      <svg
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.75}
          d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
        />
      </svg>
    ),
    title: "Share: find your people on Hypersnap",
    desc: "Post what you learn and make to Hypersnap, the open social network where your account and audience belong to you, not to a platform.",
    color: "#818cf8",
    bg: "rgba(99,102,241,0.08)",
    border: "rgba(99,102,241,0.2)",
  },
];

// ─── "What is this?" explainer for non-crypto visitors ─────────────────────────

const EXPLAINER_STEPS = [
  {
    q: "What is HomieHouse?",
    a: "Your cozy corner of the internet. It is a place to learn how to grow online, keep what you make, and share it on Hypersnap, an open social network where your account belongs to you.",
  },
  {
    q: "Who is it for?",
    a: "People with a digital-first business or side hustle, often on Instagram, who want to take it further: get organized, build a community that is theirs, and understand the creator economy and AI tools.",
  },
  {
    q: "Do I need to know crypto?",
    a: "No. You will learn to use a wallet step by step, starting with how to keep it safe and how to recover it. A wallet is your key to owning your account and your data here.",
  },
  {
    q: "What does it cost?",
    a: "Learning is free. Finishing lessons earns HH2, our learning reward, which unlocks themes and perks.",
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HomeClient() {
  const [mounted, setMounted] = useState(false);
  const { isAuthenticated } = useFarcasterUser();
  const [learnerCount, setLearnerCount] = useState(0);
  const [showExplainer, setShowExplainer] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    fetch("/api/learner-count")
      .then((r) => r.json())
      .then((d) => setLearnerCount(d.count || 0))
      .catch(() => {});
  }, [mounted]);

  if (!mounted) {
    return (
      <div
        style={{
          minHeight: "100dvh",
          background: "#09090b",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <style>{`@keyframes hhSpin{to{transform:rotate(360deg)}}`}</style>
        <div
          style={{
            width: 24,
            height: 24,
            borderRadius: "50%",
            border: "2px solid rgba(255,255,255,0.08)",
            borderTopColor: "#34d399",
            animation: "hhSpin 0.8s linear infinite",
          }}
        />
      </div>
    );
  }

  if (isAuthenticated) return <AuthenticatedHome />;

  return (
    <div className={styles.page}>
      {/* Nav */}
      <header className={styles.header}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <HHLogo size={28} />
          <span className={styles.brand}>HomieHouse</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Link
            href="/learn/library"
            className={`${styles.browseLink} hidden sm:inline`}
          >
            Browse free lessons
          </Link>
          <SignInButton />
        </div>
      </header>

      <main className={styles.main}>
        {/* ── Hero ── */}
        <section className={styles.hero}>
          {/* Live badge */}
          <div className={styles.eyebrow}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            {learnerCount > 0
              ? `${learnerCount.toLocaleString()} people learning here`
              : "Your cozy corner of the internet"}
          </div>

          <h1 className={styles.title}>
            Grow your business
            <br />
            in the digital-first world.
          </h1>

          <p className={styles.description}>
            Learn knowledge management, networking and the creator economy in
            plain English. Keep your notes and drafts yours. Share what you grow
            on Hypersnap and meet people building the same things.
          </p>

          <div className={styles.actions}>
            <div className={styles.actionRow}>
              {/* A ready-made course opens instantly; the personalized path
                  (AI-generated) stays one tap away for people who want it. */}
              <Link
                href={SAMPLE_MODULE.href}
                className={styles.primaryAction}
                onClick={() =>
                  trackEvent("join_cta_clicked", {
                    surface: "home",
                    action: "start_course",
                  })
                }
              >
                Start your first lesson <span aria-hidden="true">→</span>
              </Link>
            </div>
            <span className={styles.reassurance}>
              Free · 12 minutes · no sign-in needed ·{" "}
              <Link
                href="/learn/library/creator-first-100-fans"
                style={{ color: "inherit", textDecoration: "underline" }}
              >
                or start with your first 100 fans
              </Link>
            </span>
          </div>
        </section>

        {/* ── Live trending casts: see the app before signing in ── */}
        <section
          style={{ width: "100%", maxWidth: 720, padding: "0 20px 48px" }}
        >
          <TrendingCastList
            surface="home"
            limit={4}
            title="What people are sharing on Hypersnap right now"
          />
          <div style={{ textAlign: "center", marginTop: 18 }}>
            <p style={{ fontSize: 13, color: "#71717a", marginBottom: 12 }}>
              Sign in with your wallet to reply, like and get your own feed
            </p>
            <SignInButton />
          </div>
        </section>

        {/* ── "What is this?" explainer for newcomers ── */}
        <section className={styles.explainer}>
          <button
            onClick={() => setShowExplainer(!showExplainer)}
            className={styles.disclosure}
            aria-expanded={showExplainer}
          >
            <span>What is HomieHouse? Who is it for?</span>
            <span className={styles.disclosureIcon} aria-hidden="true">
              {showExplainer ? "−" : "+"}
            </span>
          </button>
          {showExplainer && (
            <div
              style={{
                marginTop: 12,
                display: "flex",
                flexDirection: "column",
                gap: 10,
                animation: "hh-fade-in 0.2s ease",
              }}
            >
              <style>{`@keyframes hh-fade-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}`}</style>
              {EXPLAINER_STEPS.map((item) => (
                <div
                  key={item.q}
                  style={{
                    padding: "14px 0",
                    borderBottom: "1px solid rgba(255,255,255,0.08)",
                  }}
                >
                  <p
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      color: "#e4e4e7",
                      margin: "0 0 6px",
                    }}
                  >
                    {item.q}
                  </p>
                  <p
                    style={{
                      fontSize: 13,
                      color: "#a1a1aa",
                      lineHeight: 1.6,
                      margin: 0,
                    }}
                  >
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── Sample learning module ── */}
        <section
          style={{ width: "100%", maxWidth: 720, padding: "0 20px 56px" }}
        >
          <p
            style={{
              fontSize: 12,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "#52525b",
              marginBottom: 14,
            }}
          >
            📚 Your first lesson: owning your keys
          </p>

          <Link
            href={SAMPLE_MODULE.href}
            style={{
              display: "block",
              textDecoration: "none",
              color: "inherit",
            }}
          >
            <div
              style={{
                borderRadius: 16,
                border: "1px solid rgba(52,211,153,0.2)",
                background:
                  "linear-gradient(135deg, rgba(52,211,153,0.06) 0%, rgba(9,9,11,0) 100%)",
                overflow: "hidden",
                cursor: "pointer",
                transition: "border-color 0.2s",
              }}
            >
              {/* Module header */}
              <div
                style={{
                  padding: "20px 22px",
                  borderBottom: "1px solid rgba(255,255,255,0.06)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    marginBottom: 10,
                  }}
                >
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "3px 10px",
                      borderRadius: 20,
                      background: `${DIFF_COLOR[SAMPLE_MODULE.difficulty]}22`,
                      color: DIFF_COLOR[SAMPLE_MODULE.difficulty],
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                    }}
                  >
                    {SAMPLE_MODULE.difficulty}
                  </span>
                  <span style={{ fontSize: 12, color: "#52525b" }}>
                    ⏱ {SAMPLE_MODULE.minutes} min
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color: "#34d399",
                      fontWeight: 600,
                      marginLeft: "auto",
                    }}
                  >
                    Start free →
                  </span>
                </div>
                <h3
                  style={{
                    fontSize: 18,
                    fontWeight: 700,
                    color: "#f4f4f5",
                    margin: "0 0 6px",
                    lineHeight: 1.3,
                  }}
                >
                  {SAMPLE_MODULE.title}
                </h3>
              </div>

              {/* Objectives */}
              <div
                style={{
                  padding: "16px 22px",
                  borderBottom: "1px solid rgba(255,255,255,0.06)",
                }}
              >
                <p
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "#52525b",
                    margin: "0 0 10px",
                  }}
                >
                  What you&apos;ll learn
                </p>
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 7 }}
                >
                  {SAMPLE_MODULE.objectives.map((obj, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        gap: 10,
                        alignItems: "flex-start",
                      }}
                    >
                      <span
                        style={{
                          color: "#34d399",
                          fontSize: 14,
                          flexShrink: 0,
                          marginTop: 1,
                        }}
                      >
                        ✓
                      </span>
                      <span
                        style={{
                          fontSize: 13,
                          color: "#a1a1aa",
                          lineHeight: 1.5,
                        }}
                      >
                        {obj}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Preview text */}
              <div style={{ padding: "16px 22px" }}>
                <p
                  style={{
                    fontSize: 13,
                    color: "#71717a",
                    lineHeight: 1.7,
                    margin: 0,
                  }}
                >
                  {SAMPLE_MODULE.preview}
                </p>
              </div>
            </div>
          </Link>
        </section>

        {/* ── Feature pillars ── */}
        <section
          style={{ width: "100%", maxWidth: 960, padding: "0 20px 80px" }}
        >
          <p
            style={{
              fontSize: 12,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "#52525b",
              marginBottom: 20,
              textAlign: "center",
            }}
          >
            Everything in one place
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 14,
            }}
          >
            {PILLARS.map((p) => (
              <div
                key={p.title}
                style={{
                  padding: "20px 18px",
                  borderRadius: 14,
                  background: p.bg,
                  border: `1px solid ${p.border}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ color: p.color }}>{p.icon}</div>
                <div>
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color: "#f4f4f5",
                      margin: "0 0 6px",
                    }}
                  >
                    {p.title}
                  </h3>
                  <p
                    style={{
                      fontSize: 13,
                      color: "#71717a",
                      margin: 0,
                      lineHeight: 1.6,
                    }}
                  >
                    {p.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── How it works (3 steps) ── */}
        <section
          style={{ width: "100%", maxWidth: 720, padding: "0 20px 80px" }}
        >
          <p
            style={{
              fontSize: 12,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "#52525b",
              marginBottom: 20,
              textAlign: "center",
            }}
          >
            How it works
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {[
              {
                n: "01",
                title: "Learn something in 10 minutes",
                desc: "Pick a course: your first wallet, your first 100 fans, how AI tools answer questions. Ask Homie when something is unclear.",
              },
              {
                n: "02",
                title: "Keep what you make",
                desc: "Save notes, ideas and drafts as you go, so your learning turns into a library of your own.",
              },
              {
                n: "03",
                title: "Share what you grew",
                desc: "Post it to Hypersnap, earn HH2 for each lesson, and connect with people learning the same things.",
              },
            ].map((step) => (
              <div
                key={step.n}
                style={{
                  display: "flex",
                  gap: 16,
                  padding: "18px 20px",
                  borderRadius: 14,
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid rgba(255,255,255,0.06)",
                }}
              >
                <span
                  style={{
                    fontSize: 24,
                    fontWeight: 800,
                    color: "#34d399",
                    flexShrink: 0,
                  }}
                >
                  {step.n}
                </span>
                <div>
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color: "#f4f4f5",
                      margin: "0 0 4px",
                    }}
                  >
                    {step.title}
                  </h3>
                  <p
                    style={{
                      fontSize: 13,
                      color: "#71717a",
                      margin: 0,
                      lineHeight: 1.6,
                    }}
                  >
                    {step.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Final CTA ── */}
        <section
          style={{
            width: "100%",
            maxWidth: 720,
            padding: "0 20px 80px",
            textAlign: "center",
          }}
        >
          <div
            style={{
              padding: "32px 24px",
              borderRadius: 20,
              background:
                "linear-gradient(135deg, rgba(52,211,153,0.1) 0%, rgba(99,102,241,0.08) 100%)",
              border: "1px solid rgba(52,211,153,0.18)",
            }}
          >
            <h2
              style={{
                fontSize: 24,
                fontWeight: 800,
                color: "#f4f4f5",
                margin: "0 0 8px",
              }}
            >
              Ready to grow past a side hobby?
            </h2>
            <p style={{ fontSize: 14, color: "#71717a", margin: "0 0 20px" }}>
              Start with one free lesson. We will walk you through your first
              wallet, no jargon, no pressure.
            </p>
            <Link
              href={SAMPLE_MODULE.href}
              style={{
                display: "inline-block",
                padding: "14px 32px",
                borderRadius: 12,
                background: "#34d399",
                color: "#09090b",
                fontWeight: 700,
                fontSize: 16,
                textDecoration: "none",
              }}
            >
              Start your first lesson →
            </Link>
          </div>
        </section>
      </main>

      <footer
        style={{
          textAlign: "center",
          padding: "24px 20px",
          fontSize: 12,
          color: "#3f3f46",
          borderTop: "1px solid rgba(255,255,255,0.04)",
        }}
      >
        HomieHouse · Your cozy corner of the digital-first world ·{" "}
        <Link
          href="/community"
          style={{ color: "#52525b", textDecoration: "none" }}
        >
          Community
        </Link>{" "}
        ·{" "}
        <Link
          href="/learn/library"
          style={{ color: "#52525b", textDecoration: "none" }}
        >
          Free lessons
        </Link>
      </footer>
    </div>
  );
}
