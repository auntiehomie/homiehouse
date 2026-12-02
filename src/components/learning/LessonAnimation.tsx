'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { resolveActorOverlaps } from '@/lib/lesson-actor-layout';
import type { LessonStoryboard, AnimatedActor } from '@/lib/lesson-storyboard';
import styles from './LessonAnimation.module.css';

function ActorGlyph({ shape }: { shape: AnimatedActor['shape'] }) {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
    {shape === 'coin' ? <><circle cx="24" cy="24" r="18"/><path d="M24 11v26m7-21H21a5 5 0 0 0 0 10h6a5 5 0 0 1 0 10H16"/></>
      : shape === 'person' ? <><circle cx="24" cy="12" r="8"/><path d="M8 43v-8a16 16 0 0 1 32 0v8"/></>
      : shape === 'shield' ? <><path d="m24 4 17 7v13c0 10-17 20-17 20S7 34 7 24V11Z"/><path d="m15 24 6 6 12-13"/></>
      : shape === 'document' ? <><path d="M11 3h19l8 8v34H11Zm19 0v10h8M17 22h15M17 29h15M17 36h10"/></>
      : <><path d="m24 3 20 10v24L24 46 4 37V13Zm0 19v24M4 13l20 9 20-9"/></>}
  </svg>;
}

export default function LessonAnimation({ plan }: { plan: LessonStoryboard }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);
  useEffect(() => {
    if (!playing || index >= plan.frames.length - 1) return;
    const timer = window.setTimeout(() => {
      if (document.hidden) { setPlaying(false); return; }
      setIndex(index + 1);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [index, playing, plan.frames.length]);
  const frame = plan.frames[index];

  // Measure the stage and each actor's label so overlapping model positions
  // can be pushed apart in pixels before they're drawn.
  const stageRef = useRef<HTMLDivElement>(null);
  const actorRefs = useRef(new Map<string, HTMLDivElement>());
  const labelRefs = useRef(new Map<string, HTMLSpanElement>());
  const [metrics, setMetrics] = useState<{ width: number; height: number; sizes: Record<string, { w: number; labelH: number }> } | null>(null);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const sizes: Record<string, { w: number; labelH: number }> = {};
      for (const actor of plan.actors) {
        sizes[actor.id] = { w: actorRefs.current.get(actor.id)?.offsetWidth || 80, labelH: labelRefs.current.get(actor.id)?.offsetHeight || 16 };
      }
      setMetrics(prev => {
        const next = { width: stage.clientWidth, height: stage.clientHeight, sizes };
        return prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [plan.actors]);

  const positions = useMemo(() => {
    if (!metrics || !metrics.width || !metrics.height) return null;
    const { width, height, sizes } = metrics;
    const box = (actor: AnimatedActor) => {
      const state = frame.states.find(s => s.id === actor.id)!;
      const size = sizes[actor.id] ?? { w: 80, labelH: 16 };
      const visualH = actor.shape === 'bar' ? 25 * state.amount : 44;
      const quantityH = actor.shape !== 'bar' && state.amount > 1 ? 12 : 0;
      return { id: actor.id, x: (state.x / 100) * width, y: (state.y / 100) * height, width: size.w, height: visualH + 5 + size.labelH + quantityH, anchoredBottom: actor.shape === 'bar', visible: state.visible };
    };
    const boxes = plan.actors.map(box);
    const resolved = resolveActorOverlaps(boxes.filter(b => b.visible), width, height);
    // Hidden actors still need a clamped resting place so they fade in/out on-stage.
    const hidden = resolveActorOverlaps(boxes.filter(b => !b.visible), width, height, { iterations: 0 });
    return new Map([...hidden, ...resolved]);
  }, [metrics, frame, plan.actors]);
  return <section className={styles.animation} aria-label="Animated explanation" onTouchStart={e => e.stopPropagation()} onTouchEnd={e => e.stopPropagation()}>
    <div ref={stageRef} className={styles.stage} aria-hidden="true">
      {plan.actors.map(actor => {
        const state = frame.states.find(state => state.id === actor.id)!;
        const color = state.tone === 'bad' ? '#fb7185' : state.tone === 'good' ? '#34d399' : '#a99bff';
        const pos = positions?.get(actor.id);
        return <div key={actor.id} ref={el => { if (el) actorRefs.current.set(actor.id, el); else actorRefs.current.delete(actor.id); }} data-actor={actor.id} className={styles.actor} style={{ left: pos ? pos.x : `clamp(42px, ${state.x}%, calc(100% - 42px))`, top: pos ? pos.y : `clamp(20px, ${state.y}%, calc(100% - 80px))`, opacity: state.visible ? 1 : 0, color, zIndex: state.visible ? 1 : 0, transform: actor.shape === 'bar' ? 'translate(-50%, -100%)' : 'translateX(-50%)' }}>
          {actor.shape === 'bar' ? <div className={styles.bar} style={{ height: 25 * state.amount }} /> : <ActorGlyph shape={actor.shape} />}
          <span ref={el => { if (el) labelRefs.current.set(actor.id, el); else labelRefs.current.delete(actor.id); }}>{actor.label}</span>
          {actor.shape !== 'bar' && state.amount > 1 && <div className={styles.quantity}>{Array.from({ length: state.amount }, (_, i) => <i key={i} />)}</div>}
        </div>;
      })}
    </div>
    <p className={styles.narration} aria-live={playing ? 'off' : 'polite'}>{frame.narration}</p>
    <div className={styles.controls}>
      <button type="button" disabled={index === 0} onClick={() => { setPlaying(false); setIndex(index - 1); }}>Back</button>
      <button type="button" onClick={() => { if (index === plan.frames.length - 1) setIndex(0); setPlaying(!playing || index === plan.frames.length - 1); }}>{index === plan.frames.length - 1 ? 'Replay' : playing ? 'Pause' : 'Play'}</button>
      <button type="button" disabled={index === plan.frames.length - 1} onClick={() => { setPlaying(false); setIndex(index + 1); }}>Next</button>
      <small>{index + 1} / {plan.frames.length}</small>
    </div>
  </section>;
}
