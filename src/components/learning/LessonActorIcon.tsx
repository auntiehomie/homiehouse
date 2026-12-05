"use client";

import type { IconShape } from "@/lib/lesson-actor-icon";
import styles from "./LessonActorIcon.module.css";

/**
 * Animated line icons. `cue` changes whenever the actor's state changes, which
 * remounts the icon so its action (wallet opening, key turning, coin flipping,
 * lock closing) replays on that frame.
 */
export default function LessonActorIcon({
  shape,
  tone,
  cue,
}: {
  shape: IconShape;
  tone: "neutral" | "good" | "bad";
  cue: string;
}) {
  const toneClass =
    tone === "bad" ? styles.bad : tone === "good" ? styles.good : "";
  return (
    <div
      key={cue}
      className={`${styles.icon} ${styles[shape] ?? ""} ${toneClass}`}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {glyph(shape, tone)}
      </svg>
    </div>
  );
}

function glyph(shape: IconShape, tone: "neutral" | "good" | "bad") {
  switch (shape) {
    case "wallet":
      return (
        <>
          <rect
            className={styles.card}
            x="12"
            y="8"
            width="22"
            height="14"
            rx="2"
          />
          <path
            d="M6 16h33a3 3 0 0 1 3 3v21a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3Z"
            fill="var(--icon-fill, #121122)"
          />
          <path
            className={styles.flap}
            d="M30 25h12v10H30a5 5 0 0 1 0-10Z"
            fill="var(--icon-fill, #121122)"
          />
          <circle cx="31" cy="30" r="1.6" fill="currentColor" stroke="none" />
        </>
      );
    case "key":
      return (
        <g className={styles.turn}>
          <circle cx="14" cy="24" r="8" />
          <circle cx="14" cy="24" r="2.5" />
          <path d="M22 24h21M36 24v7M42 24v5" />
        </g>
      );
    case "lock":
      return (
        <>
          <path
            className={tone === "bad" ? styles.shackleOpen : styles.shackle}
            d="M15 21v-6a9 9 0 0 1 18 0v6"
          />
          <rect x="9" y="21" width="30" height="22" rx="4" />
          <path d="M24 30v5" />
        </>
      );
    case "phone":
      return (
        <>
          <rect x="13" y="4" width="22" height="40" rx="4" />
          <rect
            className={styles.screen}
            x="17"
            y="10"
            width="14"
            height="24"
            rx="1"
            fill="currentColor"
            stroke="none"
          />
          <path d="M22 39h4" />
        </>
      );
    case "phrase":
      return (
        <>
          <path d="M10 5h22l8 8v30H10Z" />
          <path d="M32 5v8h8" />
          <path
            className={`${styles.word} ${styles.w1}`}
            d="M16 21h8M28 21h6"
          />
          <path
            className={`${styles.word} ${styles.w2}`}
            d="M16 28h6M26 28h8"
          />
          <path
            className={`${styles.word} ${styles.w3}`}
            d="M16 35h9M29 35h5"
          />
        </>
      );
    case "network":
      return (
        <>
          <path
            className={styles.link}
            d="M24 9 9 33M24 9l15 24M9 33h30M24 9v15M9 33l15-9 15 9"
          />
          <circle
            className={`${styles.node} ${styles.n1}`}
            cx="24"
            cy="9"
            r="4.5"
            fill="var(--icon-fill, #121122)"
          />
          <circle
            className={`${styles.node} ${styles.n2}`}
            cx="9"
            cy="33"
            r="4.5"
            fill="var(--icon-fill, #121122)"
          />
          <circle
            className={`${styles.node} ${styles.n3}`}
            cx="39"
            cy="33"
            r="4.5"
            fill="var(--icon-fill, #121122)"
          />
          <circle
            className={`${styles.node} ${styles.n2}`}
            cx="24"
            cy="24"
            r="3.5"
            fill="var(--icon-fill, #121122)"
          />
        </>
      );
    case "coin":
      return (
        <g className={styles.flip}>
          <circle cx="24" cy="24" r="18" />
          <path d="M24 11v26m7-21H21a5 5 0 0 0 0 10h6a5 5 0 0 1 0 10H16" />
        </g>
      );
    case "person":
      return (
        <g className={styles.bob}>
          <circle cx="24" cy="12" r="8" />
          <path d="M8 43v-8a16 16 0 0 1 32 0v8" />
        </g>
      );
    case "shield":
      return (
        <>
          <path d="m24 4 17 7v13c0 10-17 20-17 20S7 34 7 24V11Z" />
          <path
            className={tone === "bad" ? styles.cross : styles.check}
            d={tone === "bad" ? "m17 17 14 14M31 17 17 31" : "m15 24 6 6 12-13"}
          />
        </>
      );
    case "document":
      return (
        <>
          <path d="M11 3h19l8 8v34H11Zm19 0v10h8" />
          <path className={`${styles.word} ${styles.w1}`} d="M17 22h15" />
          <path className={`${styles.word} ${styles.w2}`} d="M17 29h15" />
          <path className={`${styles.word} ${styles.w3}`} d="M17 36h10" />
        </>
      );
    default:
      return (
        <g className={styles.drop}>
          <path d="m24 3 20 10v24L24 46 4 37V13Zm0 19v24M4 13l20 9 20-9" />
        </g>
      );
  }
}
