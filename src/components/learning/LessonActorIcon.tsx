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
    case "ballot":
      // A marked ballot drops through the slot.
      return (
        <>
          <g className={styles.ballotPaper}>
            <rect
              x="15"
              y="3"
              width="18"
              height="20"
              rx="2"
              fill="var(--icon-fill, #121122)"
            />
            <path className={styles.check} d="m19 13 3 3 6-7" />
          </g>
          <path
            d="M6 24h36v18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3Z"
            fill="var(--icon-fill, #121122)"
          />
          <path d="M14 24h20" strokeWidth="4" />
          <path d="M18 35h12" />
        </>
      );
    case "people":
      // Members arrive one after another.
      return (
        <>
          <g className={`${styles.member} ${styles.m1}`}>
            <circle cx="12" cy="18" r="5" />
            <path d="M3 38v-3a9 9 0 0 1 18 0v3" />
          </g>
          <g className={`${styles.member} ${styles.m3}`}>
            <circle cx="36" cy="18" r="5" />
            <path d="M27 38v-3a9 9 0 0 1 18 0v3" />
          </g>
          <g className={`${styles.member} ${styles.m2}`}>
            <circle cx="24" cy="13" r="6" fill="var(--icon-fill, #121122)" />
            <path
              d="M13 42v-4a11 11 0 0 1 22 0v4"
              fill="var(--icon-fill, #121122)"
            />
          </g>
        </>
      );
    case "ownership":
      // A person, and a token that drops into their hands.
      return (
        <>
          <circle cx="17" cy="11" r="6" />
          <path d="M5 44v-7a12 12 0 0 1 20-9" />
          <path d="M25 34h6" />
          <g className={styles.coinDrop}>
            <circle cx="35" cy="33" r="9" fill="var(--icon-fill, #121122)" />
            <path
              d="M35 28v10m3-8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4h-4"
              strokeWidth="2.4"
            />
          </g>
        </>
      );
    case "multisig":
      // Three keys; two of them approve (2 of 3).
      return (
        <>
          {[8, 24, 40].map((x) => (
            <g key={x}>
              <circle cx={x} cy="12" r="5" />
              <path d={`M${x} 17v14m0-5h3m-3 4h3`} />
            </g>
          ))}
          <path className={`${styles.sign} ${styles.s1}`} d="m4 41 3 3 5-6" />
          <path className={`${styles.sign} ${styles.s2}`} d="m20 41 3 3 5-6" />
          <circle
            cx="40"
            cy="41"
            r="2"
            fill="currentColor"
            stroke="none"
            opacity=".45"
          />
        </>
      );
    case "link":
      // Two parties, and the connection between them draws in.
      return (
        <>
          <circle cx="9" cy="16" r="5" />
          <path d="M2 36v-2a7 7 0 0 1 14 0v2" />
          <circle cx="39" cy="16" r="5" />
          <path d="M32 36v-2a7 7 0 0 1 14 0v2" />
          <path
            className={styles.linkLine}
            d="M16 24h16"
            strokeDasharray="3 4"
          />
          <circle
            className={styles.pulse}
            cx="16"
            cy="24"
            r="2.6"
            fill="currentColor"
            stroke="none"
          />
        </>
      );
    case "warning":
      return (
        <>
          <path
            className={styles.alert}
            d="M24 4 45 42H3Z"
            fill="var(--icon-fill, #121122)"
          />
          <path d="M24 17v12" />
          <circle
            className={styles.blink}
            cx="24"
            cy="35"
            r="1.8"
            fill="currentColor"
            stroke="none"
          />
        </>
      );
    case "agent":
      // A bot that blinks and lights its antenna.
      return (
        <>
          <path d="M24 5v6" />
          <circle
            className={styles.antenna}
            cx="24"
            cy="4"
            r="2.5"
            fill="currentColor"
            stroke="none"
          />
          <rect
            x="8"
            y="11"
            width="32"
            height="24"
            rx="7"
            fill="var(--icon-fill, #121122)"
          />
          <g className={styles.eyes}>
            <circle cx="18" cy="23" r="2.6" fill="currentColor" stroke="none" />
            <circle cx="30" cy="23" r="2.6" fill="currentColor" stroke="none" />
          </g>
          <path d="M14 35v5m20-5v5M4 22v5m40-5v5" />
        </>
      );
    case "vault":
      // A safe whose dial spins, then the handle turns.
      return (
        <>
          <rect
            x="5"
            y="6"
            width="38"
            height="34"
            rx="4"
            fill="var(--icon-fill, #121122)"
          />
          <path d="M11 40v4m26-4v4" />
          <g className={styles.dial}>
            <circle cx="22" cy="23" r="8" />
            <path d="M22 15v4m0 8v4m-8-8h4m8 0h4" strokeWidth="2.2" />
          </g>
          <path className={styles.handle} d="M36 18v10" />
        </>
      );
    case "gavel":
      // The gavel comes down on the block.
      return (
        <>
          <g className={styles.gavel}>
            <rect
              x="15"
              y="6"
              width="20"
              height="10"
              rx="2"
              transform="rotate(-35 25 11)"
              fill="var(--icon-fill, #121122)"
            />
            <path d="m27 17-12 16" strokeWidth="3.4" />
          </g>
          <path d="M22 44h22M27 39h12" />
        </>
      );
    case "globe":
      return (
        <>
          <circle cx="24" cy="24" r="19" fill="var(--icon-fill, #121122)" />
          <path d="M5 24h38M24 5v38" />
          <ellipse className={styles.spin} cx="24" cy="24" rx="9" ry="19" />
          <path d="M9 13h30M9 35h30" strokeWidth="2" />
        </>
      );
    case "server":
      return (
        <>
          {[5, 19, 33].map((y, i) => (
            <g key={y}>
              <rect
                x="6"
                y={y}
                width="36"
                height="10"
                rx="2"
                fill="var(--icon-fill, #121122)"
              />
              <circle
                className={`${styles.led} ${styles["l" + (i + 1)]}`}
                cx="35"
                cy={y + 5}
                r="1.8"
                fill="currentColor"
                stroke="none"
              />
              <path d={`M12 ${y + 5}h10`} strokeWidth="2" />
            </g>
          ))}
        </>
      );
    case "building": {
      // A branch opening: walls go up while it is planned or checked
      // (neutral), then the lights come on and the door opens (good).
      // A bad branch stays dark.
      const open = tone === "good";
      const dark = tone === "bad";
      return (
        <>
          <path
            className={open ? undefined : styles.wall}
            d="M6 44V18L24 6l18 12v26Z"
            fill="var(--icon-fill, #121122)"
          />
          <path d="M3 44h42" />
          {[
            [11, 21],
            [31, 21],
            [11, 31],
            [31, 31],
          ].map(([x, y], i) => (
            <rect
              key={`${x}-${y}`}
              className={
                dark
                  ? styles.winDark
                  : `${open ? styles.winOn : styles.winDim} ${styles["wn" + (i + 1)]}`
              }
              x={x}
              y={y}
              width="6"
              height="5"
              rx="1"
              strokeWidth="2"
              fill="currentColor"
            />
          ))}
          <rect
            x="20.5"
            y="31"
            width="7"
            height="13"
            rx="1"
            strokeWidth="2"
            fill={open ? "currentColor" : "var(--icon-fill, #121122)"}
            fillOpacity={open ? 0.9 : 1}
          />
          {open && (
            // The door panel swings aside to show the lit doorway.
            <rect
              className={styles.door}
              x="20.5"
              y="31"
              width="7"
              height="13"
              rx="1"
              strokeWidth="2"
              fill="var(--icon-fill, #121122)"
            />
          )}
        </>
      );
    }
    case "search":
      // A magnifying glass sweeps across what it is checking.
      return (
        <g className={styles.scan}>
          <circle cx="20" cy="20" r="12" fill="var(--icon-fill, #121122)" />
          <path d="M29 29l13 13" strokeWidth="4" />
          <path d="M14 17a7 7 0 0 1 6-5" strokeWidth="2" />
        </g>
      );
    case "chart":
      // Axes, then the price line draws in left to right.
      return (
        <>
          <path d="M6 5v37h37" />
          <path
            className={styles.trend}
            d={
              tone === "bad"
                ? "M11 14l8 7 6-4 7 11 8 6"
                : "M11 34l8-9 6 4 7-11 8-6"
            }
          />
        </>
      );
    case "bill":
      // A bill or IOU: a torn-off slip with an amount owed.
      return (
        <g className={styles.bob}>
          <path
            d="M10 4h28v39l-4.7-3-4.6 3-4.7-3-4.6 3-4.7-3-4.7 3Z"
            fill="var(--icon-fill, #121122)"
          />
          <path className={`${styles.word} ${styles.w1}`} d="M16 13h16" />
          <path className={`${styles.word} ${styles.w2}`} d="M16 20h10" />
          <text
            x="24"
            y="36"
            textAnchor="middle"
            fontSize="13"
            fontWeight="700"
            fill="currentColor"
            stroke="none"
          >
            -$
          </text>
        </g>
      );
    case "clock":
      return (
        <>
          <circle cx="24" cy="24" r="19" fill="var(--icon-fill, #121122)" />
          <path d="M24 24v-9" />
          <path className={styles.hand} d="M24 24h9" />
          <circle cx="24" cy="24" r="1.6" fill="currentColor" stroke="none" />
        </>
      );
    case "spark":
      return (
        <g className={styles.twinkle}>
          <path
            d="M24 4c2 10 5 13 15 15-10 2-13 5-15 15-2-10-5-13-15-15 10-2 13-5 15-15Z"
            fill="var(--icon-fill, #121122)"
          />
          <path
            d="M39 33c.8 4 2 5 6 6-4 1-5.2 2-6 6-.8-4-2-5-6-6 4-1 5.2-2 6-6Z"
            strokeWidth="2"
          />
        </g>
      );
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
            className={styles.netLink}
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
