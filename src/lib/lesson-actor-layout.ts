/**
 * Storyboard positions come from a model and often put actors on top of each
 * other. This resolves overlaps for one frame, in pixels, with a small
 * deterministic relaxation so animations stay smooth between frames.
 */

export interface ActorBox {
  id: string;
  /** Anchor in px: horizontal center; top edge (or bottom edge when anchoredBottom). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Bars grow upward from their anchor. */
  anchoredBottom?: boolean;
}

export interface LayoutOptions {
  gap?: number;
  padding?: number;
  iterations?: number;
}

type Rect = { left: number; top: number; w: number; h: number };

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(Math.max(v, lo), Math.max(lo, hi));

/**
 * Greedy placement in storyboard order: each actor keeps its requested spot
 * when it's free, otherwise takes the nearest free spot (searched in rings
 * around the request). Deterministic, so the same frame always lays out the
 * same way and transitions between frames stay smooth.
 * `iterations: 0` only clamps to the stage (used for hidden actors).
 */
export function resolveActorOverlaps(
  boxes: ActorBox[],
  stageWidth: number,
  stageHeight: number,
  options: LayoutOptions = {},
): Map<string, { x: number; y: number }> {
  const gap = options.gap ?? 8;
  const pad = options.padding ?? 4;
  const avoid = (options.iterations ?? 1) > 0;
  const placed: Rect[] = [];
  const out = new Map<string, { x: number; y: number }>();
  const step = 6;
  const maxRadius = Math.hypot(stageWidth, stageHeight);

  for (const b of boxes) {
    const fit = (left: number, top: number): Rect => ({
      left: clamp(left, pad, stageWidth - pad - b.width),
      top: clamp(top, pad, stageHeight - pad - b.height),
      w: b.width,
      h: b.height,
    });
    const wantLeft = b.x - b.width / 2;
    const wantTop = b.anchoredBottom ? b.y - b.height : b.y;
    const free = (r: Rect) =>
      placed.every(
        (p) =>
          !rectsOverlap(
            {
              left: r.left - gap / 2,
              top: r.top - gap / 2,
              w: r.w + gap,
              h: r.h + gap,
            },
            {
              left: p.left - gap / 2,
              top: p.top - gap / 2,
              w: p.w + gap,
              h: p.h + gap,
            },
          ),
      );

    let best = fit(wantLeft, wantTop);
    if (avoid && !free(best)) {
      let found: Rect | null = null;
      for (let radius = step; radius <= maxRadius && !found; radius += step) {
        const samples = Math.max(8, Math.round((2 * Math.PI * radius) / step));
        let bestDist = Infinity;
        for (let k = 0; k < samples; k++) {
          const angle = (2 * Math.PI * k) / samples;
          const r = fit(
            wantLeft + radius * Math.cos(angle),
            wantTop + radius * Math.sin(angle),
          );
          if (!free(r)) continue;
          const dist = Math.hypot(r.left - wantLeft, r.top - wantTop);
          // Prefer the closest spot; on ties prefer sideways moves (the stage is wide).
          if (
            dist < bestDist - 0.01 ||
            (Math.abs(dist - bestDist) <= 0.01 &&
              found &&
              Math.abs(r.top - wantTop) < Math.abs(found.top - wantTop))
          ) {
            bestDist = dist;
            found = r;
          }
        }
      }
      if (found) best = found;
      else {
        // Nowhere fully free (a crowded phone stage): take the spot that overlaps least.
        const overlapArea = (r: Rect) =>
          placed.reduce((sum, p) => {
            const w =
              Math.min(r.left + r.w, p.left + p.w) -
              Math.max(r.left, p.left) +
              gap;
            const h =
              Math.min(r.top + r.h, p.top + p.h) - Math.max(r.top, p.top) + gap;
            return sum + (w > 0 && h > 0 ? w * h : 0);
          }, 0);
        let least = overlapArea(best);
        for (let radius = step; radius <= maxRadius; radius += step * 2) {
          const samples = Math.max(
            8,
            Math.round((2 * Math.PI * radius) / (step * 2)),
          );
          for (let k = 0; k < samples; k++) {
            const angle = (2 * Math.PI * k) / samples;
            const r = fit(
              wantLeft + radius * Math.cos(angle),
              wantTop + radius * Math.sin(angle),
            );
            const area = overlapArea(r);
            if (area < least - 0.5) {
              least = area;
              best = r;
            }
          }
        }
      }
    }
    placed.push(best);
    out.set(b.id, {
      x: best.left + b.width / 2,
      y: b.anchoredBottom ? best.top + b.height : best.top,
    });
  }
  return out;
}

export function rectsOverlap(
  a: { left: number; top: number; w: number; h: number },
  b: { left: number; top: number; w: number; h: number },
) {
  return (
    a.left < b.left + b.w &&
    b.left < a.left + a.w &&
    a.top < b.top + b.h &&
    b.top < a.top + a.h
  );
}
