"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { resolveActorOverlaps } from "@/lib/lesson-actor-layout";
import type { LessonStoryboard, AnimatedActor } from "@/lib/lesson-storyboard";
import LessonActorIcon from "./LessonActorIcon";
import { drawsAsBar, iconShapeFor } from "@/lib/lesson-actor-icon";
import styles from "./LessonAnimation.module.css";

export default function LessonAnimation({ plan }: { plan: LessonStoryboard }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  useEffect(() => {
    if (!playing || index >= plan.frames.length - 1) return;
    const timer = window.setTimeout(() => {
      if (document.hidden) {
        setPlaying(false);
        return;
      }
      setIndex(index + 1);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [index, playing, plan.frames.length]);
  const frame = plan.frames[index];
  const previous = index > 0 ? plan.frames[index - 1] : undefined;

  // Measure the stage and each actor's label so overlapping model positions
  // can be pushed apart in pixels before they're drawn.
  const stageRef = useRef<HTMLDivElement>(null);
  const actorRefs = useRef(new Map<string, HTMLDivElement>());
  const labelRefs = useRef(new Map<string, HTMLSpanElement>());
  const [metrics, setMetrics] = useState<{
    width: number;
    height: number;
    sizes: Record<string, { w: number; labelH: number; h: number }>;
  } | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const sizes: Record<string, { w: number; labelH: number; h: number }> =
        {};
      for (const actor of plan.actors) {
        const el = actorRefs.current.get(actor.id);
        sizes[actor.id] = {
          w: el?.offsetWidth || 80,
          labelH: labelRefs.current.get(actor.id)?.offsetHeight || 16,
          // Whole rendered height (icon, label, quantity dots) for icon actors.
          h: el?.offsetHeight || 0,
        };
      }
      setMetrics((prev) => {
        const next = {
          width: stage.clientWidth,
          height: stage.clientHeight,
          sizes,
        };
        return prev && JSON.stringify(prev) === JSON.stringify(next)
          ? prev
          : next;
      });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [plan.actors, index]);

  // Five or more actors on a phone-sized stage: smaller icons and labels so they fit.
  const visibleCount = frame.states.filter((s) => s.visible).length;
  const compact = !!metrics && metrics.width < 440 && visibleCount >= 5;
  const positions = useMemo(() => {
    if (!metrics || !metrics.width || !metrics.height) return null;
    const { width, height, sizes } = metrics;
    const box = (actor: AnimatedActor) => {
      const state = frame.states.find((s) => s.id === actor.id)!;
      const size = sizes[actor.id] ?? { w: 80, labelH: 16, h: 0 };
      const bar = drawsAsBar(actor);
      const iconH = compact ? 34 : 44;
      const estimate = iconH + 5 + size.labelH + (state.amount > 1 ? 18 : 0);
      return {
        id: actor.id,
        x: (state.x / 100) * width,
        y: (state.y / 100) * height,
        width: size.w,
        height: bar
          ? 25 * state.amount + 5 + size.labelH
          : Math.max(size.h, estimate),
        anchoredBottom: bar,
        visible: state.visible,
      };
    };
    const boxes = plan.actors.map(box);
    const resolved = resolveActorOverlaps(
      boxes.filter((b) => b.visible),
      width,
      height,
    );
    // Hidden actors still need a clamped resting place so they fade in/out on-stage.
    const hidden = resolveActorOverlaps(
      boxes.filter((b) => !b.visible),
      width,
      height,
      { iterations: 0 },
    );
    return new Map([...hidden, ...resolved]);
  }, [metrics, frame, plan.actors, compact]);
  // Arrows for anything travelling between actors in this frame, measured
  // from icon centre to icon centre and trimmed so they don't cover the icons.
  const iconHalf = compact ? 17 : 22;
  const flowLines = (frame.flows ?? []).flatMap((flow, i) => {
    const a = positions?.get(flow.from);
    const b = positions?.get(flow.to);
    const fromActor = plan.actors.find((actor) => actor.id === flow.from);
    const toActor = plan.actors.find((actor) => actor.id === flow.to);
    if (!a || !b || !fromActor || !toActor) return [];
    const centre = (p: { x: number; y: number }, actor: AnimatedActor) => ({
      x: p.x,
      y: drawsAsBar(actor) ? p.y - 20 : p.y + iconHalf,
    });
    const start = centre(a, fromActor);
    const end = centre(b, toActor);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    const trim = iconHalf + 10;
    if (length < trim * 2 + 8) return [];
    const ux = dx / length;
    const uy = dy / length;
    // Curve slightly so a request and its reply between the same pair don't overlap.
    const bend = 18;
    const x1 = start.x + ux * trim;
    const y1 = start.y + uy * trim;
    const x2 = end.x - ux * trim;
    const y2 = end.y - uy * trim;
    const cx = (x1 + x2) / 2 - uy * bend;
    const cy = (y1 + y2) / 2 + ux * bend;
    return [
      {
        key: `${index}-${i}-${flow.from}-${flow.to}`,
        d: `M${x1},${y1} Q${cx},${cy} ${x2},${y2}`,
      },
    ];
  });
  // Actors taking part in this step stay bright; the rest step back.
  const active = new Set<string>();
  for (const flow of frame.flows ?? []) {
    active.add(flow.from);
    active.add(flow.to);
  }
  for (const state of frame.states) {
    const before = previous?.states.find((s) => s.id === state.id);
    if (
      !before ||
      before.tone !== state.tone ||
      before.amount !== state.amount ||
      before.visible !== state.visible ||
      before.x !== state.x ||
      before.y !== state.y
    )
      active.add(state.id);
  }
  return (
    <section
      className={styles.animation}
      aria-label="Animated explanation"
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div
        ref={stageRef}
        className={`${styles.stage} ${compact ? styles.compact : ""}`}
        aria-hidden="true"
      >
        {metrics && flowLines.length > 0 && (
          <svg
            className={styles.flows}
            width={metrics.width}
            height={metrics.height}
            viewBox={`0 0 ${metrics.width} ${metrics.height}`}
          >
            <defs>
              <marker
                id="lesson-flow-head"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L10,5 L0,10 z" fill="#c4b8ff" />
              </marker>
            </defs>
            {flowLines.map((line) => (
              <g key={line.key} data-flow={line.key}>
                <path
                  d={line.d}
                  className={styles.flowPath}
                  markerEnd="url(#lesson-flow-head)"
                />
                <circle r="5" className={styles.flowDot}>
                  <animateMotion
                    dur="1.6s"
                    repeatCount="indefinite"
                    path={line.d}
                  />
                </circle>
              </g>
            ))}
          </svg>
        )}
        {plan.actors.map((actor) => {
          const state = frame.states.find((state) => state.id === actor.id)!;
          const color =
            state.tone === "bad"
              ? "#fb7185"
              : state.tone === "good"
                ? "#34d399"
                : "#a99bff";
          const pos = positions?.get(actor.id);
          const icon = iconShapeFor(actor);
          const before = previous?.states.find((s) => s.id === actor.id);
          // Replay the icon's action on the first frame and whenever its state changes.
          const changed =
            !before ||
            before.tone !== state.tone ||
            before.amount !== state.amount ||
            before.visible !== state.visible ||
            before.x !== state.x ||
            before.y !== state.y;
          const moved =
            !!before && (before.x !== state.x || before.y !== state.y);
          let cue = `${actor.id}:0`;
          for (let i = index; i > 0; i--) {
            const a = plan.frames[i].states.find((s) => s.id === actor.id);
            const b = plan.frames[i - 1].states.find((s) => s.id === actor.id);
            if (
              !a ||
              !b ||
              a.tone !== b.tone ||
              a.amount !== b.amount ||
              a.visible !== b.visible ||
              a.x !== b.x ||
              a.y !== b.y
            ) {
              cue = `${actor.id}:${i}`;
              break;
            }
          }
          return (
            <div
              key={actor.id}
              ref={(el) => {
                if (el) actorRefs.current.set(actor.id, el);
                else actorRefs.current.delete(actor.id);
              }}
              data-actor={actor.id}
              data-changed={changed ? "true" : undefined}
              data-active={active.has(actor.id) ? "true" : undefined}
              className={`${styles.actor} ${moved && state.visible ? styles.moving : ""} ${state.visible && !active.has(actor.id) ? styles.resting : ""}`}
              style={{
                left: pos
                  ? pos.x
                  : `clamp(42px, ${state.x}%, calc(100% - 42px))`,
                top: pos
                  ? pos.y
                  : `clamp(20px, ${state.y}%, calc(100% - 80px))`,
                opacity: state.visible ? 1 : 0,
                color,
                zIndex: state.visible ? 1 : 0,
                transform: drawsAsBar(actor)
                  ? "translate(-50%, -100%)"
                  : "translateX(-50%)",
              }}
            >
              {drawsAsBar(actor) ? (
                <div
                  className={styles.bar}
                  style={{ height: 25 * state.amount }}
                />
              ) : (
                <LessonActorIcon
                  shape={icon === "bar" ? "spark" : icon}
                  tone={state.tone}
                  cue={cue}
                />
              )}
              <span
                ref={(el) => {
                  if (el) labelRefs.current.set(actor.id, el);
                  else labelRefs.current.delete(actor.id);
                }}
              >
                {actor.label}
              </span>
              {!drawsAsBar(actor) && state.amount > 1 && (
                <div className={styles.quantity}>
                  {Array.from({ length: state.amount }, (_, i) => (
                    <i key={i} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className={styles.narration} aria-live={playing ? "off" : "polite"}>
        {frame.narration}
      </p>
      <div className={styles.controls}>
        <button
          type="button"
          disabled={index === 0}
          onClick={() => {
            setPlaying(false);
            setIndex(index - 1);
          }}
        >
          Back
        </button>
        <button
          type="button"
          onClick={() => {
            if (index === plan.frames.length - 1) setIndex(0);
            setPlaying(!playing || index === plan.frames.length - 1);
          }}
        >
          {index === plan.frames.length - 1
            ? "Replay"
            : playing
              ? "Pause"
              : "Play"}
        </button>
        <button
          type="button"
          disabled={index === plan.frames.length - 1}
          onClick={() => {
            setPlaying(false);
            setIndex(index + 1);
          }}
        >
          Next
        </button>
        <small>
          {index + 1} / {plan.frames.length}
        </small>
      </div>
    </section>
  );
}
