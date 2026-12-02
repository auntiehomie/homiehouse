import { rectsOverlap, resolveActorOverlaps, type ActorBox } from '@/lib/lesson-actor-layout';

const rect = (b: ActorBox, p: { x: number; y: number }) => ({
  left: p.x - b.width / 2, top: b.anchoredBottom ? p.y - b.height : p.y, w: b.width, h: b.height,
});

function expectNoOverlap(boxes: ActorBox[], W: number, H: number) {
  const out = resolveActorOverlaps(boxes, W, H);
  const rects = boxes.map(b => rect(b, out.get(b.id)!));
  for (let i = 0; i < rects.length; i++) {
    expect(rects[i].left).toBeGreaterThanOrEqual(0);
    expect(rects[i].top).toBeGreaterThanOrEqual(0);
    expect(rects[i].left + rects[i].w).toBeLessThanOrEqual(W);
    expect(rects[i].top + rects[i].h).toBeLessThanOrEqual(H);
    for (let j = i + 1; j < rects.length; j++) expect(rectsOverlap(rects[i], rects[j])).toBe(false);
  }
  return out;
}

it('separates the overlapping Ethereum lesson frame reported on iPad', () => {
  // Same shape as the reported frame: Upgrade Path and Decentralization stacked at the center.
  const W = 528, H = 300;
  expectNoOverlap([
    { id: 'vision', x: 0.3 * W, y: 0.4 * H, width: 104, height: 49 + 48 },
    { id: 'upgrade', x: 0.5 * W, y: 0.5 * H, width: 90, height: 49 + 32 },
    { id: 'network', x: 0.7 * W, y: 0.4 * H, width: 100, height: 49 + 32 + 12 },
    { id: 'decentral', x: 0.5 * W, y: 0.58 * H, width: 112, height: 49 + 16 + 12 },
    { id: 'throughput', x: 0.8 * W, y: 0.3 * H, width: 80, height: 25 * 4 + 21, anchoredBottom: true },
  ], W, H);
});

it('leaves already-separated actors where the storyboard put them', () => {
  const boxes: ActorBox[] = [
    { id: 'a', x: 100, y: 40, width: 80, height: 70 },
    { id: 'b', x: 400, y: 40, width: 80, height: 70 },
  ];
  const out = resolveActorOverlaps(boxes, 528, 300);
  expect(out.get('a')).toEqual({ x: 100, y: 40 });
  expect(out.get('b')).toEqual({ x: 400, y: 40 });
});

it('handles identical positions deterministically and keeps actors on stage', () => {
  const boxes: ActorBox[] = Array.from({ length: 4 }, (_, i) => ({ id: String(i), x: 10, y: 290, width: 80, height: 70 }));
  const first = expectNoOverlap(boxes, 528, 300);
  expect(resolveActorOverlaps(boxes, 528, 300)).toEqual(first);
});

it('fits six actors on a phone-width stage', () => {
  const boxes: ActorBox[] = Array.from({ length: 6 }, (_, i) => ({ id: String(i), x: 150, y: 120, width: 72, height: 70 }));
  expectNoOverlap(boxes, 340, 280);
});
