/**
 * Course casts that @thehomie posts from /api/agent/course-cast: the main
 * cast at noon Detroit time on its date, then `followUp` as a reply about
 * three hours later. Mirrors the "HomieHouse Learn — Cast Calendar" Sheet;
 * edit here (the Sheet is the planning copy, the bot reads this file).
 */
export type CourseCast = {
  /** Local date in America/Detroit, YYYY-MM-DD. */
  date: string;
  /** Curated course id; the cast embeds its library page. */
  course: string;
  text: string;
  followUp: string;
};

export const COURSE_CAST_CALENDAR: CourseCast[] = [
  {
    date: "2026-12-07",
    course: "wallet-basics",
    text: "Quick one: what does a crypto wallet actually protect?\n\nA) Coins stored in the app\nB) Private keys that authorize transactions\nC) Exchange support access\n\nAnswer in the replies. 60-second lesson below 👇",
    followUp:
      "B. Your coins live on-chain. The wallet protects the keys that prove you can move them. Leak the keys and the coins go with them.",
  },
  {
    date: "2026-12-08",
    course: "scam-defense",
    text: "Which of these is the strongest scam warning?\n\nA) Clear fees and time to research\nB) Guaranteed returns + pressure to act now\nC) Open-source code and public docs\n\nAnswer below, then take the 60-second lesson 👇",
    followUp:
      "B. A promised return plus a ticking clock is the classic pattern. Slowing down is most of the defense.",
  },
  {
    date: "2026-12-09",
    course: "transaction-safety",
    text: "Myth: connecting your wallet to a site is the same as signing.\n\nFact: connecting shares your address. Signing grants something, like an approval that lets a contract spend your tokens up to a limit.\n\nRead before you sign. 60 seconds 👇",
    followUp:
      "Bonus: an unlimited approval exposes more funds if that contract is ever compromised. Set limits and revoke what you don't use.",
  },
  {
    date: "2026-12-10",
    course: "agent-permissions-and-oversight",
    text: "You want an AI agent to summarize public posts. What should it get access to?\n\nA) All your messages\nB) Read public posts + write a private draft\nC) Publish and change account settings\n\nAnswer below. Free 60-second lesson 👇",
    followUp:
      "B. Give an agent only what the task needs, and keep a human approval step before anything public, like posting.",
  },
  {
    date: "2026-12-11",
    course: "wallet-basics",
    text: "Weekend wallet check:\n• Separate an everyday wallet from long-term storage\n• Keep your recovery phrase offline\n• Verify every address before you send\n\nOne-minute lesson on why each matters 👇",
    followUp:
      "Why separate wallets? It limits how much is exposed if an app or approval goes bad. It doesn't change fees or prices.",
  },
  {
    date: "2026-12-14",
    course: "risk-budget",
    text: "Which money belongs in a speculative risk budget?\n\nA) Next month's rent\nB) Emergency savings\nC) Money you could lose entirely without missing essentials\n\nAnswer below 👇",
    followUp:
      "C. Size the bet before you buy, not after it moves. Essential money stays out.",
  },
  {
    date: "2026-12-15",
    course: "network-states-foundations",
    text: "Can an online community become a country?\n\nBalaji's roadmap starts with an online startup society, not recognition or a currency. The hard part is the gap between a thriving community and political recognition.\n\nWhere do you land? 👇",
    followUp:
      "A big member count measures how many people meet a membership definition. On its own it doesn't show consent to every rule, or recognition by anyone else.",
  },
  {
    date: "2026-12-16",
    course: "protocol-due-diligence",
    text: "You see a protocol showing a high yield. What's the first question to ask?\n\nA) Is the logo good?\nB) Where does the return come from?\nC) Will the price go up tomorrow?\n\n60-second lesson 👇",
    followUp:
      "B. Every yield is payment for some risk: fees, incentives, leverage, or something else. Trace it before you deposit.",
  },
  {
    date: "2026-12-17",
    course: "agent-payments-with-x402",
    text: "How does an AI agent pay for an API call?\n\nWith x402, the service answers HTTP 402: payment required, plus the terms. The agent can pay and retry.\n\nWhat x402 doesn't do: decide how much the agent may spend. That's on you 👇",
    followUp:
      "The app or its operator sets the policy: approved purpose, price limits, which services, and a record of what was bought.",
  },
  {
    date: "2026-12-18",
    course: "scam-defense",
    text: 'Holiday giveaway in your DMs? "Support" asking you to verify your wallet?\n\nPause. Leave the message. Find the official channel yourself.\n\nNobody legit needs your recovery phrase. 60-second lesson 👇',
    followUp:
      "Use contact info you find yourself, not the link in the message. The scammer controls that link.",
  },
  {
    date: "2026-12-21",
    course: "network-states-governance",
    text: 'In a community, which of these is "voice" rather than "exit"?\n\nA) Moving out\nB) Cancelling membership\nC) Proposing a budget change while staying a member\n\nAnswer below 👇',
    followUp:
      "C. Voice changes things from inside; exit leaves. A good charter makes both real and says how power can be challenged.",
  },
  {
    date: "2026-12-22",
    course: "transaction-safety",
    text: "What can a token approval do?\n\nA) Let a contract spend your tokens up to a limit\nB) Reverse a transaction\nC) Recover a lost seed phrase\n\nAnswer below 👇",
    followUp:
      "A. Every signature grants something. Narrow the amount, and revoke approvals you no longer need.",
  },
  {
    date: "2026-12-23",
    course: "network-states-inclusion",
    text: "If every member of a new community agrees on a rule, does everyone it affects agree?\n\nNot necessarily. Neighbors and nonmembers didn't get a vote.\n\nFreedom for whom? Lesson 👇",
    followUp:
      "To test whether a project is really open, look at participation costs and barriers for different groups, not the welcome message.",
  },
  {
    date: "2026-12-28",
    course: "network-states-alternatives",
    text: 'Which governance safeguard can you actually test?\n\nA) "Our founder will always be good"\nB) "Everyone will agree forever"\nC) An appeal process with a reviewer and a deadline\n\n👇',
    followUp:
      "C. A mechanism can be inspected. Promises about people's future behavior can't.",
  },
  {
    date: "2026-12-29",
    course: "risk-budget",
    text: "Before you set 2027 price targets, set a risk budget:\n• Decide what you can afford to lose\n• Cap any single position\n• Keep essential money out\n\n60-second lesson 👇",
    followUp:
      "Correlated bets can fail together. Size positions as if they might.",
  },
  {
    date: "2026-12-30",
    course: "agent-permissions-and-oversight",
    text: "Handing more work to AI agents in 2027?\n1. Give it one specific task\n2. Limit access to what that task needs\n3. Approve anything public or costly yourself\n4. Review results before widening access\n\nLesson 👇",
    followUp:
      "Publishing is the clearest example: public and hard to undo, so a person reviews the exact post first.",
  },
  {
    date: "2026-12-31",
    course: "wallet-basics",
    text: "New year, new wallet habits:\n☐ Recovery phrase written down, offline\n☐ Everyday wallet separate from savings\n☐ Old token approvals revoked\n☐ Test transfer before big sends\n\nStart with the 60-second lesson 👇",
    followUp:
      "Know someone who just set up their first wallet? Send this their way.",
  },
];
