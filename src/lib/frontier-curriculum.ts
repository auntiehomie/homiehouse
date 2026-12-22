import type { CuratedLesson } from './safety-curriculum';

const nistPqcStandards = {
  label: 'NIST: First finalized post-quantum encryption standards (2024)',
  url: 'https://www.nist.gov/news-events/news/2024/08/nist-releases-first-3-finalized-post-quantum-encryption-standards',
};
const nistPqcProject = {
  label: 'NIST: Post-Quantum Cryptography project',
  url: 'https://csrc.nist.gov/projects/post-quantum-cryptography',
};
const snapchainRepo = {
  label: 'Snapchain: open-source Farcaster data layer',
  url: 'https://github.com/farcasterxyz/snapchain',
};
const snapchainWhitepaper = {
  label: 'Snapchain whitepaper',
  url: 'https://docs.neynar.com/snapchain/whitepaper',
};
const trueFans = {
  label: 'Kevin Kelly: 1,000 True Fans',
  url: 'https://kk.org/thetechnium/1000-true-fans/',
};
const investorGov = {
  label: 'Investor.gov: fraud red flags',
  url: 'https://www.investor.gov/',
};
const ethereumDefi = {
  label: 'Ethereum.org: Decentralized finance (DeFi)',
  url: 'https://ethereum.org/defi/',
};
const ethereumSecurity = {
  label: 'Ethereum.org security and scam prevention',
  url: 'https://ethereum.org/security/',
};
const nistGenAiProfile = {
  label: 'NIST: Generative AI Profile (AI RMF)',
  url: 'https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence',
};

/** Courses added Dec 2026; the catalog marks these as new. */
export const NEW_COURSE_IDS = new Set([
  'post-quantum-basics',
  'who-keeps-your-casts',
  'creator-first-100-fans',
  'defi-first-swap',
  'how-language-models-answer',
  'farcaster-export',
  'business-second-brain',
]);

/**
 * Beginner on-ramps for topics the hub had no free course on yet:
 * post-quantum security, Hypersnap and nodes, creators, DeFi, and AI basics.
 */
export const FRONTIER_CURRICULUM: CuratedLesson[] = [
  {
    module: {
      id: 'post-quantum-basics',
      title: 'Will Quantum Computers Break Crypto?',
      description: 'Learn what a large quantum computer could actually break, what it could not, and what the new post-quantum standards change.',
      whyItMatters: 'Quantum headlines swing between panic and dismissal. Knowing which systems are exposed helps you ignore "quantum-proof" hype and follow the real upgrades.',
      objectives: [
        'Name which kinds of cryptography a large quantum computer threatens',
        'Explain "harvest now, decrypt later"',
        'Describe what NIST standardized in 2024',
        'Choose calm, practical steps for your own wallets',
      ],
      estimatedMinutes: 12,
      difficulty: 'beginner',
      tags: ['post-quantum', 'security', 'cryptography', 'future-proofing'],
    },
    relatedLessons: ['wallet-basics', 'scam-defense'],
    intro: 'A large, error-corrected quantum computer would not break "all encryption." It would break specific math that much of the internet and most blockchains rely on today. The fix is to move to different math, and that migration has already started.',
    concepts: [
      { title: 'Not all crypto is equally exposed', explanation: 'Public-key systems such as RSA and the elliptic-curve signatures used by most wallets rest on math problems that Shor\'s algorithm could solve on a big enough quantum computer. Hash functions and symmetric encryption are affected far less; larger sizes are the usual answer there. No publicly known quantum computer is anywhere near large enough to do this today.', analogy: 'A new kind of lock pick works on one lock design. You replace those locks, not every door in town.' },
      { title: 'Harvest now, decrypt later', explanation: 'Someone can record encrypted traffic today and wait for a machine that can break it. That is why secrets that must stay private for many years, such as health or government data, are moving first. For blockchains the issue is signatures: many chains reveal your public key once you send from an address.', analogy: 'A locked diary is only as safe as the lock will be when someone finally gets to try it.' },
      { title: 'The new standards exist', explanation: 'In 2024 NIST finalized its first post-quantum standards: ML-KEM for exchanging keys and ML-DSA and SLH-DSA for signatures. They are built on different math and usually use larger keys and signatures. Blockchains will need protocol upgrades and wallet migrations to adopt quantum-safe signatures.', analogy: 'The new locks exist. Fitting them to every building is the slow part.' },
    ],
    practicalExample: 'Jordan sees a token promising "the only quantum-proof chain, buy before Q-Day." Instead of rushing, Jordan checks which signature scheme it uses, whether it follows the NIST standards, and whether the claim comes with any public review. There is none, so Jordan passes.',
    quickActions: [
      'Write down which wallets you use and which chain each one is on',
      'Follow the official upgrade announcements for those chains and wallets',
      'Treat "quantum-proof, buy now" pitches like any other urgency scam',
    ],
    summary: 'Quantum risk is real but specific and not immediate. New standards exist, migrations are underway, and the best personal defense today is staying informed and ignoring hype.',
    quiz: [
      { question: 'Which kind of cryptography is most threatened by a large quantum computer?', options: ['Public-key signatures like RSA and elliptic curves', 'Every password ever written', 'Paper wallets only', 'Two-factor apps only'], correctIndex: 0, explanation: 'Shor\'s algorithm targets the math behind RSA and elliptic-curve cryptography. Hashes and symmetric encryption are affected much less.' },
      { question: 'What does "harvest now, decrypt later" mean?', options: ['Mining tokens now and selling later', 'Recording encrypted data today to break it once a capable machine exists', 'Backing up a recovery phrase twice', 'Delaying a transaction to save fees'], correctIndex: 1, explanation: 'Long-lived secrets are at risk even before the machine exists, because the encrypted data can be stored and attacked later.' },
      { question: 'A project says it is the only quantum-proof chain and you must buy this week. What is the best response?', options: ['Buy quickly before the price moves', 'Share your recovery phrase to migrate', 'Treat the urgency as a red flag and check its claims and reviews', 'Move all funds to an exchange'], correctIndex: 2, explanation: 'Real migrations are announced publicly by the chains and wallets you already use. Urgency plus a vague technical claim is a classic scam pattern.' },
    ],
    sources: [nistPqcStandards, nistPqcProject],
  },
  {
    module: {
      id: 'who-keeps-your-casts',
      title: 'Who Keeps Your Casts? Nodes, Snapchain, and Hypersnap',
      description: 'See where your posts actually live on decentralized social, what a node does, and what changes when you run your own.',
      whyItMatters: 'On a decentralized network, nobody owns the only copy of your posts. Knowing how nodes, signers, and forks work helps you choose apps and infrastructure you can trust.',
      objectives: [
        'Explain what a node stores and why many copies matter',
        'Distinguish your account, your signers, and the apps that use them',
        'Describe what a fork like Hypersnap is',
        'Decide whether running your own node is worth it for you',
      ],
      estimatedMinutes: 12,
      difficulty: 'beginner',
      tags: ['decentralized-social', 'hypersnap', 'nodes', 'decentralization'],
    },
    relatedLessons: ['transaction-safety', 'network-states-foundations'],
    intro: 'When you cast, your post is not saved in one company\'s database. It is a signed message that gets copied across a network of nodes. HomieHouse reads and writes through a Hypersnap node.',
    concepts: [
      { title: 'Your post is a signed message', explanation: 'Your account is registered onchain and gets a numeric ID. Each cast is signed with a key linked to that account, so any node can check it really came from you. Apps you approve hold a signer key that can post for you, which is why reviewing and removing old signers matters.', analogy: 'A signed letter can be photocopied by anyone, but only you can sign a new one.' },
      { title: 'Nodes keep the copies', explanation: 'Snapchain is the blockchain-like network that stores and syncs this social data. Many independent nodes hold the same data, so no single app can quietly delete or rewrite your history. Apps either run their own node or rely on someone else\'s.', analogy: 'A library with many branches still has your book when one branch closes.' },
      { title: 'Forks and your own node', explanation: 'Hypersnap is a fork of Snapchain: a separate implementation run by a different team. A fork\'s name, roadmap, or token is not an endorsement from the original project, so check each team\'s own announcements. Running your own node means reading data without a middleman, but it needs an always-on machine and plenty of storage.', analogy: 'Running a node is like keeping your own copy of the town records instead of calling the clerk every time.' },
    ],
    practicalExample: 'Amani builds a small app and starts on a free hosted API. When rate limits and outages slow her down, she sets up her own node on a machine with large SSDs. Her app now reads the network directly, and she can see exactly which network it points to.',
    quickActions: [
      'Open your account settings and review which apps hold a signer for you',
      'Remove signers for apps you no longer use',
      'Find out which node or API your favorite app reads from',
    ],
    summary: 'Your casts are signed messages copied across many nodes. Guard your signers, check which network an app uses, and consider running a node when independence matters to you.',
    quiz: [
      { question: 'Why can any node verify that a cast came from you?', options: ['The app emails you a code', 'The cast is signed with a key linked to your account', 'Nodes trust the most popular app', 'Every cast is reviewed by a moderator'], correctIndex: 1, explanation: 'Signatures let anyone check authorship without trusting the app that delivered the cast.' },
      { question: 'What is a signer?', options: ['A key an app holds so it can post on your behalf', 'A paid verification badge', 'A backup of your recovery phrase', 'A type of token'], correctIndex: 0, explanation: 'Apps you approve hold signer keys. Review them like token approvals and remove ones you no longer use.' },
      { question: 'Hypersnap is a fork of Snapchain. What does that tell you?', options: ['It is the same software under a new name', 'Its token is endorsed by the original team', 'It is a separate implementation by a different team, so check its own announcements', 'It cannot store casts'], correctIndex: 2, explanation: 'A fork is its own project. Judge its claims by its own team\'s documentation, not by the original project\'s reputation.' },
    ],
    sources: [snapchainRepo, snapchainWhitepaper],
  },
  {
    module: {
      id: 'creator-first-100-fans',
      title: 'Your First 100 True Fans',
      description: 'Build a small, loyal audience on decentralized social and compare the main ways creators get paid, with the tradeoffs of each.',
      whyItMatters: 'Follower counts are easy to chase and hard to live on. A small group of people who genuinely value your work is a sturdier start than a viral moment.',
      objectives: [
        'Explain the true-fans idea and why it suits small creators',
        'Pick a focus people can recognize and return to',
        'Compare tips, subscriptions, mints, and creator coins',
        'Know which questions to ask before launching a coin',
      ],
      estimatedMinutes: 12,
      difficulty: 'beginner',
      tags: ['creator-economy', 'creators', 'decentralized-social'],
    },
    relatedLessons: ['risk-budget', 'scam-defense'],
    intro: 'You do not need a million followers to make something sustainable. You need people who show up for your work and are willing to support it directly. Start there, then choose how they can pay you.',
    concepts: [
      { title: 'True fans, not totals', explanation: 'Kevin Kelly\'s essay argues that a creator can earn a living from roughly a thousand people who will buy what they make. The exact number matters less than the shift: serve a specific group well instead of chasing everyone.', analogy: 'A neighborhood bakery thrives on regulars, not on one viral photo.' },
      { title: 'Be easy to recognize', explanation: 'Pick a focus people can describe in one sentence and show up on a rhythm they can count on. Reply to people who engage, join the channels where your audience already talks, and invite feedback in public.', analogy: 'A weekly show people can set a reminder for beats a random broadcast.' },
      { title: 'Match the money to the relationship', explanation: 'Tips reward a single post. Subscriptions fund steady work. Mints sell a specific piece. Creator coins tie supporters to a market price that can fall, so they bring liquidity, expectation, legal, and tax questions. Start with the simplest model your fans understand.', analogy: 'Ask for a tip jar before you ask people to buy shares in the band.' },
    ],
    practicalExample: 'Rosa posts a short how-to every Tuesday in one channel and answers every reply. After two months, about sixty people engage regularly. She opens a low-cost subscription for early access before considering a coin.',
    quickActions: [
      'Write your focus in one sentence a stranger would understand',
      'Choose a posting day and keep it for four weeks',
      'List the ten people who engage most and thank each one',
    ],
    summary: 'Grow a small, loyal audience first, then pick the simplest way for them to support you. Price-linked tokens bring extra risk for you and for your fans.',
    quiz: [
      { question: 'What is the core idea behind "true fans"?', options: ['Buy followers to look popular', 'Serve a specific group who directly support your work', 'Post as often as possible about everything', 'Only launch a token'], correctIndex: 1, explanation: 'The essay focuses on a reachable number of committed supporters, not on mass reach.' },
      { question: 'Which payment model ties supporters to a market price that can fall?', options: ['A one-time tip', 'A monthly subscription', 'A creator coin', 'A thank-you reply'], correctIndex: 2, explanation: 'Coins trade on a market, so supporters can lose money. That changes the relationship and brings extra questions.' },
      { question: 'What is a good first step for a new creator?', options: ['Launch a coin on day one', 'Pick a clear focus and a consistent rhythm', 'Promise holders a return', 'Post only when trending'], correctIndex: 1, explanation: 'A recognizable focus and steady rhythm build the audience every payment model depends on.' },
    ],
    sources: [trueFans, investorGov],
  },
  {
    module: {
      id: 'defi-first-swap',
      title: 'Your First Swap: Slippage, Gas, and Price Impact',
      description: 'Understand what happens when you swap tokens on a decentralized exchange and the settings that protect you from a bad fill.',
      whyItMatters: 'A swap can go through and still cost far more than expected. Price impact, slippage settings, fees, and fake tokens are where beginners lose money.',
      objectives: [
        'Explain how a decentralized exchange sets a price',
        'Tell price impact apart from slippage tolerance',
        'Account for network fees before you swap',
        'Confirm you are buying the real token',
      ],
      estimatedMinutes: 12,
      difficulty: 'beginner',
      tags: ['defi', 'finance', 'trading', 'swaps'],
    },
    relatedLessons: ['transaction-safety', 'protocol-due-diligence'],
    intro: 'A decentralized exchange swaps tokens with a smart contract instead of a company in the middle. That gives you control, and it also leaves you to check the details a company would usually handle.',
    concepts: [
      { title: 'The pool sets the price', explanation: 'Many exchanges use liquidity pools: two tokens locked in a contract that prices trades by their balance. A big trade in a small pool moves the price a lot. That move is price impact, and your wallet or the app usually shows it before you confirm.', analogy: 'Pouring a bucket into a bathtub raises the water more than pouring it into a lake.' },
      { title: 'Slippage is your safety limit', explanation: 'Prices can change between when you click and when the trade is included in a block. Slippage tolerance is the worst price change you will accept; past it, the trade fails instead of filling. A very high setting invites bots to trade around you at your expense.', analogy: 'Slippage tolerance is telling the auctioneer your top bid, not your hope.' },
      { title: 'Fees and fakes', explanation: 'Each swap pays a network fee, and a pool fee may apply too, so tiny swaps can cost more than they are worth. Anyone can create a token with a popular name or ticker. Copy the contract address from an official source instead of searching by name.', analogy: 'Two cans can share a label. Check the barcode.' },
    ],
    practicalExample: 'Theo wants $50 of a new token. The swap screen shows 9% price impact and a $4 fee. He checks the contract address on the project\'s official site, finds a deeper pool, keeps slippage low, and pays about 1% impact instead.',
    quickActions: [
      'Before your next swap, read the price impact and fee lines out loud',
      'Set slippage as low as the trade allows instead of the maximum',
      'Save official contract addresses for tokens you trade often',
    ],
    summary: 'Check the real token, the price impact, the slippage limit, and the fees before you confirm. A swap that succeeds can still be a bad trade.',
    quiz: [
      { question: 'What usually causes high price impact?', options: ['A large trade in a small liquidity pool', 'Using a hardware wallet', 'Swapping on a weekend', 'A low slippage setting'], correctIndex: 0, explanation: 'Price impact grows with trade size relative to pool depth.' },
      { question: 'What does slippage tolerance control?', options: ['The network fee', 'The worst price change you will accept before the trade fails', 'Which wallet signs the trade', 'How long the token exists'], correctIndex: 1, explanation: 'It is a limit. Past it, the trade reverts rather than filling at a worse price.' },
      { question: 'What is the safest way to find the right token?', options: ['Search the ticker and pick the first result', 'Ask in DMs for a link', 'Copy the contract address from an official source', 'Choose the one with the highest price'], correctIndex: 2, explanation: 'Names and tickers can be copied. A contract address from an official source identifies the real token.' },
    ],
    sources: [ethereumDefi, ethereumSecurity],
  },
  {
    module: {
      id: 'how-language-models-answer',
      title: 'How a Language Model Actually Answers You',
      description: 'Learn how chatbots turn your prompt into a reply, why they sometimes make things up, and how to check and use their answers well.',
      whyItMatters: 'AI answers sound confident whether or not they are right. Knowing how they are produced helps you get better results and catch mistakes before they cost you.',
      objectives: [
        'Explain that a model predicts text one piece at a time',
        'Describe what the context window is',
        'Recognize why models produce confident errors',
        'Use a simple routine to check important answers',
      ],
      estimatedMinutes: 12,
      difficulty: 'beginner',
      tags: ['ai', 'llm', 'language-models'],
    },
    relatedLessons: ['agent-permissions-and-oversight', 'scam-defense'],
    intro: 'A chatbot does not look answers up in a hidden encyclopedia. It generates text that fits your question based on patterns it learned. That makes it fast and flexible, and it also explains its most common mistakes.',
    concepts: [
      { title: 'One piece at a time', explanation: 'A language model breaks text into small pieces called tokens and repeatedly predicts a likely next piece given everything before it. Training on huge amounts of text makes those predictions useful, but a fluent answer is not proof of a correct one.', analogy: 'It is like autocomplete that has read a library, not a librarian checking the shelf.' },
      { title: 'The context window', explanation: 'The model only sees what fits in its context window: your message, earlier conversation, and any documents or search results the app adds. Give it the facts it needs, and it does better. Leave them out, and it may fill the gap with something plausible.', analogy: 'A substitute teacher can only use the notes left on the desk.' },
      { title: 'Check what matters', explanation: 'Models can state wrong facts, invent sources, or follow instructions hidden in pasted text. For anything about money, health, law, or security, ask for sources, open them yourself, and never paste private keys, recovery phrases, or passwords into a chat.', analogy: 'Treat it like a fast, well-read intern: helpful, but you sign off on the work.' },
    ],
    practicalExample: 'Priya asks a chatbot which wallet settings to change. It names a menu that does not exist in her wallet. She asks for the source, sees none, and checks the wallet\'s own help page instead.',
    quickActions: [
      'Next time you ask AI a factual question, ask for sources and open one',
      'Paste the relevant facts into your prompt instead of assuming it knows them',
      'Make a rule: no keys, phrases, or passwords in any chat',
    ],
    summary: 'Language models predict likely text from what is in their context. Give them good input, verify important claims, and keep secrets out.',
    quiz: [
      { question: 'How does a language model produce a reply?', options: ['It copies a stored answer from a database', 'It predicts a likely next piece of text again and again', 'A person types every answer', 'It searches every website live, every time'], correctIndex: 1, explanation: 'Generation is repeated next-token prediction. Some apps add search, but the model still writes the reply this way.' },
      { question: 'Why can a model state something false with confidence?', options: ['It is designed to lie', 'Fluent text is not the same as a checked fact', 'It only works offline', 'Confidence means it searched the web'], correctIndex: 1, explanation: 'The model aims for plausible text. Plausible and correct often overlap, but not always.' },
      { question: 'Which should never go into a chatbot?', options: ['A question about gas fees', 'A public article', 'Your wallet recovery phrase', 'A draft cast'], correctIndex: 2, explanation: 'Recovery phrases and keys give full control of funds. No legitimate tool needs them in a chat.' },
    ],
    sources: [nistGenAiProfile],
  },
];
