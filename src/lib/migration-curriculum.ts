import type { CuratedLesson } from './safety-curriculum';

const farcasterAccounts = {
  label: 'Farcaster docs: Accounts',
  url: 'https://docs.farcaster.xyz/learn/what-is-farcaster/accounts',
};
const farcasterChangeCustody = {
  label: 'Farcaster docs: Change custody address',
  url: 'https://docs.farcaster.xyz/developers/guides/accounts/change-custody',
};
const ethereumSecurity = {
  label: 'Ethereum.org security and scam prevention',
  url: 'https://ethereum.org/security/',
};

/** The course the first-visit migration guide points Farcaster newcomers to. */
export const FARCASTER_EXPORT_COURSE_ID = 'farcaster-export';

/**
 * Roadmap item 4 (docs/VISION_LEARNING_HUB.md): moving from Farcaster to
 * Hypersnap, taught as a lesson. It never asks anyone to type a recovery
 * phrase into a website, HomieHouse included.
 */
export const MIGRATION_CURRICULUM: CuratedLesson[] = [
  {
    module: {
      id: FARCASTER_EXPORT_COURSE_ID,
      title: 'Bring Your Farcaster Account to Hypersnap',
      description: 'Learn which wallet owns your Farcaster account, how to move its recovery phrase into a wallet app safely, and how to start posting from HomieHouse.',
      whyItMatters: 'Your account, follows and casts already live on the network. Moving the wallet that owns them is the one step where a mistake can hand your account to someone else.',
      objectives: [
        'Tell the wallet that owns your account apart from app keys',
        'Move a recovery phrase into a wallet app without exposing it',
        'Sign in to HomieHouse and approve posting from the owning wallet',
      ],
      estimatedMinutes: 15,
      difficulty: 'beginner',
      tags: ['decentralized-social', 'migration', 'wallet', 'security'],
    },
    relatedLessons: ['wallet-basics', 'who-keeps-your-casts', 'scam-defense'],
    intro: 'You do not need a new account to use HomieHouse. Your Farcaster ID, follows and casts are on the network, and Hypersnap reads the same records. What you bring over is control: the wallet that owns your account, so you can approve HomieHouse to post for you.',
    concepts: [
      {
        title: 'One wallet owns your account',
        explanation: 'Your account is a numeric Farcaster ID (FID) registered onchain to one Ethereum address, called the custody address. That wallet can approve apps, change who owns the account and set a recovery address. Apps you use get their own app keys (signers) that can post for you but cannot take the account. If you signed up in the Farcaster app, the app created the custody wallet for you and keeps its recovery phrase.',
        analogy: 'The custody wallet is the deed to the house. App keys are door keys you hand out and can take back.',
      },
      {
        title: 'Move the phrase offline, into a wallet app',
        explanation: 'The Farcaster app lets you view the recovery phrase for the wallet it made for you; look in its settings, and use the app\'s own help pages if menus have moved. Write the words on paper or type them straight into a wallet app you trust, using its "import a wallet" option. Never paste the phrase into a website, a chat or a form, and never screenshot it. HomieHouse will never ask for it. Anyone who has these words owns your account.',
        analogy: 'Copying the deed by hand in your own kitchen is fine. Faxing it to a stranger who says they are from the county office is not.',
      },
      {
        title: 'Sign in, then approve posting',
        explanation: 'In HomieHouse, connect the wallet app that now holds your custody wallet and sign the login message. Then choose Enable posting and approve the signature request. It creates a HomieHouse app key; it costs nothing and asks for no recovery phrase. Only an ordinary wallet (an EOA) can approve posting today; smart-contract wallets are not supported yet. Afterwards, review your old app keys and remove ones you no longer use.',
        analogy: 'You are not moving house. You are giving a new, trusted neighbor a spare key.',
      },
    ],
    practicalExample: 'Dana signed up in the Farcaster app last year. She opens its settings, reveals her recovery phrase, and types the words into her phone wallet\'s import screen with nobody around. In HomieHouse she connects that wallet, signs in, taps Enable posting and approves one signature. Her follows and casts are already there, and her phrase never touched a website.',
    quickActions: [
      'Find which address owns your account before you move anything',
      'Import the recovery phrase into a wallet app by hand, never by pasting it into a site',
      'Sign in to HomieHouse with that wallet and approve posting',
    ],
    summary: 'Your account already lives on the network. Move only the owning wallet, keep its recovery phrase offline, and give HomieHouse an app key it can use to post for you.',
    quiz: [
      {
        question: 'What does the custody wallet control?',
        options: ['Only your profile picture', 'Ownership of your account, including which apps can post for you', 'Your casts\' text', 'Nothing once you have an app key'],
        correctIndex: 1,
        explanation: 'The custody address owns the FID. App keys can post, but only the owner approves them or transfers the account.',
      },
      {
        question: 'A site says it can migrate your Farcaster account if you paste your recovery phrase. What should you do?',
        options: ['Paste it quickly before the offer ends', 'Paste half the words to be safe', 'Close the page; no real migration needs your phrase on a website', 'Email the phrase instead'],
        correctIndex: 2,
        explanation: 'Anyone with the phrase owns the account. Real migrations only ask your wallet to sign a message.',
      },
      {
        question: 'What does enabling posting in HomieHouse ask for?',
        options: ['Your recovery phrase', 'A signature from the wallet that owns your account', 'A payment in ETH', 'A brand-new account'],
        correctIndex: 1,
        explanation: 'The owning wallet signs an approval for a HomieHouse app key. No phrase, payment or new account is needed.',
      },
      {
        question: 'Which wallet can approve posting in HomieHouse today?',
        options: ['Any smart-contract wallet', 'An ordinary wallet (EOA) that owns your account', 'Any wallet linked only for login', 'A wallet on a different person\'s phone'],
        correctIndex: 1,
        explanation: 'Posting approval needs the custody wallet, and smart-contract custody is not supported yet. A wallet linked only for login may be able to sign in but not approve posting.',
      },
    ],
    sources: [farcasterAccounts, farcasterChangeCustody, ethereumSecurity],
  },
];
