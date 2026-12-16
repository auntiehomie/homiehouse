# HomieHouse vision: a learning incubation hub

_Written 2026-12-12 from Amanda's answers to the vision questions. This is the north star for product decisions; the roadmap at the bottom is the build order._

## The one-sentence version

HomieHouse is a cozy corner of the internet where people new to the digital-first, AI-first world learn to grow online, keep what they make private, and share what they choose on Hypersnap.

## Who it's for first

People who run a **digital-first business on Instagram** and are busy. They know how to post, but they're confused about how to take the business beyond a side hobby: knowledge management, networking and the creator economy. They are not crypto people, and they should never feel like they walked onto a trading floor.

## What they walk away with

1. **A vault of notes and creations** that belongs to them and that only they can read.
2. **A following on Hypersnap**, earned by sharing what they've learned and made.
3. **A part in growing the Hypersnap protocol** (more people casting, more people understanding nodes and ownership).

Other social networks can come later. The focus is decentralized social on Hypersnap.

## The three rooms

| Room      | Verb    | What lives there                                                   | Who can see it                                      |
| --------- | ------- | ------------------------------------------------------------------ | --------------------------------------------------- |
| **Learn** | grow    | Courses, learning paths, progress, HH2 rewards, Ask Homie as tutor | Progress is **shareable** (a benefit of HomieHouse) |
| **Vault** | keep    | Notes, drafts, creations                                           | **Only the owner** (end-to-end encrypted)           |
| **Share** | connect | Hypersnap feed, casts, channels, community, DMs                    | Public (casts) or chosen people (DMs)               |

Learning is the front door. The Hypersnap feed stays, one tap away.

## Principles

- **Learning-forward.** Home and navigation lead with Learn. Everything else supports it.
- **Wallet-first, taught gently.** Newcomers learn to use a wallet as part of onboarding. The first lesson is wallet basics. Wallet setup is a lesson, not a wall.
- **Private means end-to-end encrypted.** Notes and drafts are encrypted on the user's device before they leave it. The server (and Amanda as operator) stores only ciphertext and cannot read it.
- **Recovery is a lesson too.** Keys are protected by a passkey and a recovery kit. Setting up recovery teaches the recovery practices every digital-first person needs.
- **The AI only sees what you hand it.** Ask Homie is a tutor, a platform guide and a writing helper. It never reads the vault on its own; the user shares a note with it on purpose, each time.
- **Money features stay out of a newcomer's way.** HH2 starts as a learning reward. It becomes tradable later. Swaps, staking, the shop and sponsored casts live behind "More", not in the main path.
- **Feel like Terminus.** Smooth, consistent animations and transitions; a calm, confident style.
- **Feel like Mastodon's community.** The spirit and the kind of people it draws: thoughtful, community-minded, non-algorithmic.
- **Self-hosting is a learning topic, not a requirement.** HomieHouse is a home people move into, not a server they must run. Lessons can teach self-hosting for those who want it.

## Farcaster → Hypersnap migration

We are still bringing people over from Farcaster. HomieHouse needs a guided path that teaches how to export a Farcaster wallet (recovery phrase / custody address) and use it on Hypersnap, building on `MigrationGuide` and `docs/MIGRATION_ONBOARDING.md`. It should be framed as a lesson, with safety warnings about never pasting a recovery phrase into a website.

## Roadmap (build order)

1. **Learning-first home and navigation** _(done, #567)_. Landing page rewritten for digital-first business owners; signed-in home leads with the learning path; navigation grouped into Grow / Keep / Share, with money and power-user features under "More".
2. **Encrypted vault for notes** _(notes and compose drafts done, see `docs/ENCRYPTED_VAULT.md`)_. Client-side encryption (AES-GCM) with a key wrapped by a passkey (WebAuthn PRF where supported) and a printable recovery kit; ciphertext stored in Postgres or QStorage; migration for existing plaintext notes; the AI only gets notes the user explicitly shares.
3. **Wallet-first onboarding course.** First-run flow: wallet basics lesson → connect or create a wallet → set up recovery → first cast. Ties into the embedded-wallet spike in `docs/EMBEDDED_EVM_WALLET.md`.
4. **Farcaster export course** _(first lesson built: `farcaster-export` in `src/lib/migration-curriculum.ts`, linked from the first-visit guide)_. Step-by-step migration lesson (see above).
5. **Digital-first business track** _(first lesson built: `business-second-brain` in `src/lib/business-curriculum.ts`)_. Courses for Instagram-first business owners: knowledge management (a second brain), turning followers into a community, the creator economy on decentralized social, moving an audience to Hypersnap, AI as a business assistant. Starts from the existing `creator-first-100-fans` module.
6. **Shareable progress and "share what you grew".** Progress cards and cast templates so finishing a lesson or a creation turns into a Hypersnap post, and people with similar interests can find each other.
7. **Motion polish pass.** A shared set of transitions (page, sheet, card) applied across the app, Terminus-smooth, respecting `prefers-reduced-motion`.
8. **Encrypted DMs on Coppice** (see `docs/DIRECT_MESSAGE_COPPICE_PLAN.md`).
9. **HH2 tradability**, once the learning-reward loop is proven.
