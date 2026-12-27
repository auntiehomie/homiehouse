import { CURATED_CURRICULUM } from "./curated-curriculum";

/**
 * Topic patterns for each free course. When a mention to @thehomie asks about
 * one of these, the bot's reply embeds that course so the answer leads
 * somewhere to learn more. Order matters: the first course whose pattern
 * matches wins, so narrower topics come before broad ones.
 */
const COURSE_PATTERNS: Array<{ course: string; pattern: RegExp }> = [
  {
    course: "post-quantum-basics",
    pattern: /\b(quantum|post[- ]?quantum|pqc|shor'?s|ml-kem|ml-dsa|q-day)\b/i,
  },
  {
    course: "farcaster-export",
    pattern:
      /\b(migrat\w*|export\w*|leav(e|ing)|mov(e|ing)|import\w*)\b[^.?!]*\bfarcaster\b|\bfarcaster\b[^.?!]*\b(migrat\w*|export\w*|recovery phrase|custody)\b/i,
  },
  {
    course: "who-keeps-your-casts",
    pattern: /\b(hypersnap|snapchain|nodes?|hubs?|signers?|fork(ed)?)\b/i,
  },
  {
    course: "agent-payments-with-x402",
    pattern: /\b(x402|402|agent payments?|pay per (call|request))\b/i,
  },
  {
    course: "agent-permissions-and-oversight",
    pattern: /\b(ai agents?|agentic|agent permissions?|autonomous agents?)\b/i,
  },
  {
    course: "business-second-brain",
    pattern:
      /\b(second brain|knowledge management|note[- ]?taking|organi[sz]e (my )?(notes|ideas)|para method|zettelkasten)\b/i,
  },
  {
    course: "how-language-models-answer",
    pattern:
      /\b(llms?|language models?|chat ?gpt|chatbots?|hallucinat\w*|prompts?|claude|gemini)\b/i,
  },
  {
    course: "creator-first-100-fans",
    pattern:
      /\b(creators?|creator coins?|audience|true fans|followers|zora|monetiz\w*)\b/i,
  },
  {
    course: "defi-first-swap",
    pattern:
      /\b(swaps?|swapping|slippage|price impact|dex|uniswap|liquidity pools?|gas fees?)\b/i,
  },
  {
    course: "protocol-due-diligence",
    pattern: /\b(yield|apy|apr|vaults?|tvl|audits?|staking)\b/i,
  },
  {
    course: "transaction-safety",
    pattern: /\b(approvals?|revoke|signing|sign a transaction|allowance)\b/i,
  },
  {
    course: "scam-defense",
    pattern:
      /\b(scams?|scammers?|phishing|rug ?pulls?|drainers?|impersonat\w*)\b/i,
  },
  {
    course: "wallet-basics",
    pattern:
      /\b(wallets?|seed phrase|recovery phrase|private keys?|self[- ]custody|hardware wallet)\b/i,
  },
  {
    course: "risk-budget",
    pattern:
      /\b(how much should i (buy|invest)|risk budget|position size|portfolio)\b/i,
  },
  {
    course: "network-states-foundations",
    pattern: /\b(network states?|balaji|startup societ\w*|pop-?up cit\w*)\b/i,
  },
];

const KNOWN = new Set(CURATED_CURRICULUM.map(({ module }) => module.id));

/** The free course that best fits a question, if any. */
export function matchCourse(text: string): string | undefined {
  return COURSE_PATTERNS.find(
    ({ course, pattern }) => KNOWN.has(course) && pattern.test(text),
  )?.course;
}

/** Course page link tagged so bot-driven visits show up as their own campaign. */
export function botCourseLink(
  course: string,
  origin = process.env.NEXT_PUBLIC_BASE_URL || "https://homiehouse.app",
): string {
  const url = new URL(`/learn/library/${course}`, origin);
  url.searchParams.set("utm_source", "farcaster");
  url.searchParams.set("utm_medium", "bot_reply");
  url.searchParams.set("utm_campaign", "thehomie");
  url.searchParams.set("utm_content", course);
  return url.toString();
}
