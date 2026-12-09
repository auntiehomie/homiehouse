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
  {
    date: "2027-01-04",
    course: "post-quantum-basics",
    text: "Will quantum computers break crypto?\n\nA) Yes, all of it, tomorrow\nB) Some public-key math, once a big enough machine exists\nC) Never, it's all hype\n\nAnswer below. New free lesson 👇",
    followUp:
      "B. Signatures like the ones most wallets use are the target. Hashes are far less exposed, and no machine that big exists today.",
  },
  {
    date: "2027-01-05",
    course: "who-keeps-your-casts",
    text: "When you cast, who keeps your post?\n\nA) One company's server\nB) Many independent nodes holding signed copies\nC) Nobody, it disappears\n\nHomieHouse runs on its own Hypersnap node. New lesson 👇",
    followUp:
      "B. Your cast is a signed message copied across nodes, so no single app can quietly rewrite your history.",
  },
  {
    date: "2027-01-06",
    course: "how-language-models-answer",
    text: "A chatbot gives you a confident answer with a source link.\n\nWhat's your next move?\n\nA) Trust it, it cited something\nB) Open the source and check it says that\nC) Ask again until it agrees\n\n👇",
    followUp:
      "B. Models can invent sources that look real. Open the link before you act on anything about money or security.",
  },
  {
    date: "2027-01-07",
    course: "defi-first-swap",
    text: "Your swap screen says 9% price impact.\n\nWhat does that mean?\n\nA) A 9% network fee\nB) Your trade moves the pool price about 9%\nC) 9% cashback\n\nNew beginner DeFi lesson 👇",
    followUp:
      "B. Big trade, small pool. Try a smaller size or a deeper pool, and keep slippage tight.",
  },
  {
    date: "2027-01-08",
    course: "creator-first-100-fans",
    text: "Creators: what matters more in year one?\n\nA) 10,000 followers who scroll past\nB) 100 people who show up every week\n\nWe made a free lesson on building your first true fans 👇",
    followUp:
      "B. A small group who actually engage is the base every payment model, from tips to subscriptions, depends on.",
  },
  {
    date: "2027-01-11",
    course: "post-quantum-basics",
    text: "\"Harvest now, decrypt later\"\n\nSomeone records encrypted data today and waits for a machine that can break it.\n\nThat's why long-lived secrets are moving to post-quantum crypto first. 12-minute lesson 👇",
    followUp:
      "NIST finalized its first post-quantum standards in 2024: ML-KEM for key exchange, ML-DSA and SLH-DSA for signatures.",
  },
  {
    date: "2027-01-12",
    course: "who-keeps-your-casts",
    text: "Quick account check: how many apps can post as you right now?\n\nEvery app you approved holds a signer. Old ones are like spare keys you forgot about.\n\nReview them in 2 minutes 👇",
    followUp:
      "Remove signers for apps you no longer use. It's the decentralized-social version of revoking old token approvals.",
  },
  {
    date: "2027-01-13",
    course: "defi-first-swap",
    text: "Two tokens share the same name and ticker. Which is real?\n\nA) The cheaper one\nB) The first search result\nC) The one whose contract address matches the official site\n\n👇",
    followUp:
      "C. Anyone can copy a name. Save official contract addresses for tokens you trade.",
  },
  {
    date: "2027-01-14",
    course: "agent-permissions-and-oversight",
    text: "Your AI agent can post for you. What should happen before it publishes?\n\nA) Nothing, speed wins\nB) A person reviews the exact post\nC) It asks another AI\n\nLesson 👇",
    followUp:
      "B. Public and hard to undo means human approval. Let the agent draft, you decide.",
  },
  {
    date: "2027-01-15",
    course: "creator-first-100-fans",
    text: "Tip, subscription, mint, or creator coin?\n\nOnly one ties your supporters to a market price that can fall.\n\nWhich one? Answer below 👇",
    followUp:
      "Creator coin. That brings liquidity, expectation, legal and tax questions. Start with the simplest model your fans understand.",
  },
  {
    date: "2027-01-18",
    course: "how-language-models-answer",
    text: "How does a chatbot write its reply?\n\nA) It looks it up in a hidden encyclopedia\nB) It predicts the next piece of text, over and over\nC) A person types it\n\n👇",
    followUp:
      "B. That's why fluent isn't the same as correct. Give it the facts it needs and check what matters.",
  },
  {
    date: "2027-01-19",
    course: "scam-defense",
    text: "New scam pitch going around: \"the only quantum-proof chain, buy before Q-Day.\"\n\nUrgency + vague tech claim = slow down.\n\n60-second scam lesson 👇",
    followUp:
      "Real quantum migrations get announced by the chains and wallets you already use, not by a stranger with a deadline.",
  },
  {
    date: "2027-01-20",
    course: "who-keeps-your-casts",
    text: "Thinking about running your own node?\n\nYou get: data without a middleman, no rate limits\nYou need: an always-on machine and lots of SSD\n\nWhat would you build with one? 👇",
    followUp:
      "HomieHouse reads and writes through its own Hypersnap node. Ask @thehomie anything about how that works.",
  },
  {
    date: "2027-01-21",
    course: "defi-first-swap",
    text: "Slippage tolerance at 49% \"so the trade goes through\"?\n\nThat's also telling bots how much they can take from you.\n\nKeep it as low as the trade allows. Lesson 👇",
    followUp:
      "Slippage tolerance is your worst acceptable price, not a speed setting. Past it, the trade fails instead of filling badly.",
  },
  {
    date: "2027-01-22",
    course: "creator-first-100-fans",
    text: "Creator challenge for the next 4 weeks:\n1. One-sentence focus\n2. Same posting day every week\n3. Thank your 10 most engaged people\n\nWho's in? 👇",
    followUp:
      "Drop your one-sentence focus in the replies. We want to see what you're making.",
  },
  {
    date: "2027-01-25",
    course: "wallet-basics",
    text: "Brand new to crypto? Start here:\n• What a wallet really protects\n• Why your recovery phrase stays offline\n• Why a daily wallet is separate from savings\n\nFree, no sign-in, 12 minutes 👇",
    followUp:
      "Know someone who just set up their first wallet? Send this their way.",
  },
  {
    date: "2027-01-26",
    course: "post-quantum-basics",
    text: "Which is least threatened by a future quantum computer?\n\nA) RSA\nB) Elliptic-curve signatures\nC) Hash functions like SHA-256\n\nAnswer below 👇",
    followUp:
      "C. Hashes are affected much less; larger sizes handle it. RSA and elliptic curves are the ones that need new math.",
  },
  {
    date: "2027-01-27",
    course: "protocol-due-diligence",
    text: "You just made your first swap. Now a vault offers 40% APY.\n\nFirst question?\n\nA) How fast can I deposit?\nB) Where does the 40% come from?\n\n👇",
    followUp:
      "B. Every yield is payment for some risk. Trace it before you deposit.",
  },
  {
    date: "2027-01-28",
    course: "agent-payments-with-x402",
    text: "AI agents can now pay for API calls with x402.\n\nWho decides how much an agent can spend?\n\nA) The protocol\nB) You or the app's operator\nC) The API\n\n👇",
    followUp:
      "B. x402 handles the payment request. The spending limits, approved services and records are on you.",
  },
  {
    date: "2027-01-29",
    course: "network-states-foundations",
    text: "Friday debate: could an online community ever become a country?\n\nThere's a strong case and real counterpoints. We lay out both in a free course.\n\nWhere do you land? 👇",
    followUp:
      "The gap between a thriving community and political recognition is the hard part. Explore both sides in the lesson.",
  },
];
