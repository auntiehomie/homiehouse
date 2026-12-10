import { normalizeLessonScenes, type LessonScene } from "@/lib/lesson-scene";

const inflight = new Map<string, Promise<LessonScene | null>>();
// v3: storyboards gained flows (arrows between actors) and a stricter layout
// prompt. Older saved plans are the jumbled ones, so they regenerate.
// v4: literal icons (building, search, chart, bill) and processes that end in
// their outcome. Every saved plan is redrawn once with the new rules.
const CACHE_PREFIX = "hh_lesson_scene_v4:";
const LEGACY_PREFIXES = ["hh_lesson_scene_v2:", "hh_lesson_scene_v3:"];
let legacyPurged = false;
function purgeLegacyScenes(): void {
  if (legacyPurged) return;
  legacyPurged = true;
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (key && LEGACY_PREFIXES.some((prefix) => key.startsWith(prefix)))
        localStorage.removeItem(key);
    }
  } catch {
    /* storage is optional */
  }
}

function keyForText(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return CACHE_PREFIX + (hash >>> 0).toString(36);
}

export function loadExistingLessonScene(
  text: string,
): Promise<LessonScene | null> {
  const cardText = text.trim();
  if (cardText.length < 10 || cardText.length > 2000)
    return Promise.resolve(null);
  purgeLegacyScenes();
  const key = keyForText(cardText);
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (saved?.text === cardText) {
      const plan = normalizeLessonScenes([saved.plan], cardText)[0];
      if (
        plan?.source === cardText &&
        (plan.layout === "storyboard" || plan.layout === "tokenization")
      )
        return Promise.resolve(plan);
    }
  } catch {
    /* Continue without a local cache. */
  }
  const pending = inflight.get(cardText);
  if (pending) return pending;
  const request = fetch("/api/lesson-scene", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: cardText }),
  })
    .then(async (response) => (response.ok ? response.json() : null))
    .then((data) => {
      const validated = normalizeLessonScenes([data?.plan], cardText)[0];
      const plan =
        validated?.source === cardText &&
        (validated.layout === "storyboard" ||
          validated.layout === "tokenization")
          ? validated
          : null;
      if (plan)
        try {
          localStorage.setItem(key, JSON.stringify({ text: cardText, plan }));
        } catch {
          /* storage is optional */
        }
      return plan;
    })
    .catch(() => null)
    .finally(() => inflight.delete(cardText));
  inflight.set(cardText, request);
  return request;
}
