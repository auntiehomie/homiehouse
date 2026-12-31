import type { CatalogSection } from "@/lib/curated-curriculum";

/** The public page for each catalog shelf. Kept apart from learn-topics so client code stays small. */
export const TOPIC_PATHS: Record<Exclude<CatalogSection, "premium">, string> = {
  ai: "/learn/topics/ai-agents",
  safety: "/learn/topics/crypto-safety",
  defi: "/learn/topics/defi-basics",
  creator: "/learn/topics/creator-economy",
  frontier: "/learn/topics/decentralized-social-and-post-quantum",
  network: "/learn/network-states",
};
