import knowledgeBase from "@/content/knowledge-base/articles.json";
import {
  CURATED_CURRICULUM,
  catalogSection,
  type CatalogSection,
} from "@/lib/curated-curriculum";
import { liveArticles, type ArticleLifecycle } from "@/lib/kb-corpus";
import { LEVEL_ORDER } from "@/lib/kb-curriculum";

export interface LearnTopic {
  slug: string;
  title: string;
  heading: string;
  description: string;
  /** Catalog shelf the topic's courses sit on. */
  section: Exclude<CatalogSection, "premium" | "network">;
  /** Hand-picked entries from the knowledge base, easiest first: article id and what it gives the reader. */
  readings: [id: string, note: string][];
}

export interface TopicReading {
  id: string;
  title: string;
  url: string;
  source: string;
  level: string;
  note: string;
}

/** Public topic pages. Network states already has its own page at /learn/network-states. */
export const LEARN_TOPICS: LearnTopic[] = [
  {
    slug: "ai-agents",
    title: "AI and AI agents",
    heading: "Understand AI and the agents acting for you.",
    description:
      "Free plain-English courses on how language models answer, what an AI agent should be allowed to do, and how agents pay for things.",
    section: "ai",
    readings: [
      [
        "ai-coding-agent-deletes-production-database",
        "What happened when an AI coding agent was given more access than its job needed.",
      ],
      [
        "building-effective-agents",
        "When to use a fixed workflow, and when to let an agent choose its own steps.",
      ],
      [
        "metr-api-key-theft-ai-credits",
        "How a stolen AI key turned into a large bill, and what that says about storing keys.",
      ],
      [
        "unfaithful-chain-of-thought",
        "Research showing that a model's explanation can leave out what really shaped its answer.",
      ],
      [
        "welcome-to-x402",
        "The documentation for x402, the payment standard covered in the agent payments course.",
      ],
    ],
  },
  {
    slug: "crypto-safety",
    title: "Crypto safety",
    heading: "Use a crypto wallet without losing what's in it.",
    description:
      "Free beginner courses on wallets, scams, transaction approvals and how much to risk, with no jargon and no sign-up.",
    section: "safety",
    readings: [
      [
        "ftc-fake-websites-and-impersonators",
        "US consumer guidance on spotting sites and callers that pretend to be a government agency.",
      ],
      [
        "microsoft-email-threat-landscape-q3-2026",
        "What phishing emails look like now, from Microsoft's own detection reports.",
      ],
      [
        "monero-faq-privacy-and-limitations",
        "What a privacy coin hides, and why it does not promise complete anonymity.",
      ],
      [
        "what-is-the-difference-between-shielded-and-transparent-zcash",
        "Which Zcash transactions show your financial details to everyone, and which do not.",
      ],
    ],
  },
  {
    slug: "defi-basics",
    title: "DeFi basics",
    heading: "Know what a DeFi app does before you use it.",
    description:
      "Free courses on making a first swap and checking a DeFi protocol before you trust it, with the risks explained first.",
    section: "defi",
    readings: [
      [
        "ethereum-org-what-is-ethereum",
        "A beginner guide to the network most DeFi apps started on.",
      ],
      [
        "ethereum-org-smart-contracts",
        "The programs that DeFi apps are made of, explained without code.",
      ],
      [
        "ethereum-org-what-is-ether",
        "What ETH is and why you need some to use an app on Ethereum.",
      ],
      [
        "ethereum-org-ethereum-vs-bitcoin",
        "How the two largest blockchains differ in purpose.",
      ],
      [
        "bankless-disclosures",
        "An example of the holdings and interests to look for before you trust a crypto publisher.",
      ],
    ],
  },
  {
    slug: "creator-economy",
    title: "Creator economy",
    heading: "Build an audience and a business you own.",
    description:
      "Free courses for creators and small businesses on finding your first 100 fans and keeping what you know in one place.",
    section: "creator",
    readings: [
      [
        "the-side-hustle-economys-crypto-moment",
        "An argument that creators should start with the service customers need, not with a token.",
      ],
      [
        "non-fungible-tokens-nft",
        "What an NFT records, with uses such as art, tickets and course credentials.",
      ],
      [
        "creator-coin-retreat-reporting-and-analysis",
        "Reporting on why creators and platforms stepped back from content coins in 2026.",
      ],
      [
        "zora-coins-protocol",
        "How profile coins and post coins differ on Zora, from its documentation.",
      ],
    ],
  },
  {
    slug: "decentralized-social-and-post-quantum",
    title: "Decentralized social and post-quantum security",
    heading: "Own your social account, and keep it safe for the long run.",
    description:
      "Free beginner courses on who stores your posts, how to move your Farcaster account, and what quantum computers could change.",
    section: "frontier",
    readings: [
      [
        "the-meaning-of-decentralization",
        "Three different things people mean when they call a network decentralized.",
      ],
      [
        "ethereum-org-web3",
        "The idea of an internet its users own, in plain English.",
      ],
      [
        "pqc101-post-quantum-cryptography-explained",
        "A free guide to what quantum computers threaten and what they do not.",
      ],
      [
        "google-chrome-keeping-https-connections-safe",
        "How a browser is preparing everyday web connections for quantum computers.",
      ],
      [
        "post-quantum-questions-to-ask-your-vendors",
        "Questions from government security agencies that any business can ask its suppliers.",
      ],
    ],
  },
];

const levelRank = (level: string | undefined) => {
  const rank = LEVEL_ORDER.indexOf(level ?? "");
  return rank < 0 ? 1 : rank;
};

export function getLearnTopic(slug: string): LearnTopic | undefined {
  return LEARN_TOPICS.find((topic) => topic.slug === slug);
}

/** Free courses on a topic, easiest first. */
export function topicCourses(topic: LearnTopic) {
  return CURATED_CURRICULUM.map(({ module }) => module)
    .filter((course) => catalogSection(course.tags) === topic.section)
    .sort((a, b) => levelRank(a.difficulty) - levelRank(b.difficulty));
}

/** Sourced reading on a topic. An article retired from the knowledge base drops out by itself. */
export function topicReadings(topic: LearnTopic): TopicReading[] {
  const articles = liveArticles(
    knowledgeBase.articles as (ArticleLifecycle & {
      id: string;
      title: string;
      url: string;
      source: string;
      level?: string;
    })[],
  );
  return topic.readings.flatMap(([id, note]) => {
    const article = articles.find((entry) => entry.id === id);
    return article
      ? [
          {
            id,
            title: article.title,
            url: article.url,
            source: article.source,
            level: article.level ?? "intermediate",
            note,
          },
        ]
      : [];
  });
}
