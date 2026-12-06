# Direct messages on Coppice: evaluation and plan

**Status:** proposal, December 6, 2026. Nothing here ships yet. Read with
[DIRECT_MESSAGE_PROTOCOL_DESIGN.md](DIRECT_MESSAGE_PROTOCOL_DESIGN.md), whose threat
model and relay requirements still apply.

**Source:** [QuilibriumNetwork/coppice-client](https://github.com/QuilibriumNetwork/coppice-client),
commit `af46f04` (initial commit, Nov 27, 2026), MIT or Apache-2.0.

## Why Coppice fits Homiehouse

- **Same direction as our plan.** The Coppice engine implements the group E2EE design
  in Hypersnap's `FIP-coppice-spec.md`. Our `/messages` page already expects messages
  carried by the user's Hypersnap node (`hypersnap.mailbox.v1`), and Amanda runs her own node.
- **We don't write the cryptography.** Our design rule 1 says not to build a new ratchet
  or cipher. Coppice provides the ratchets, membership, encrypted storage and send retries.
- **It runs in a browser.** `coppice-client.wasm` runs the full SDK in a dedicated worker:
  - storage in OPFS;
  - a vault whose data key is wrapped by a non-extractable WebCrypto key;
  - several tabs share one writer.
- **Built for one-to-one messages.** `FixedAccounts::direct` pins exactly two accounts.
  Private first contact (signed one-use offers) covers messaging someone you've never talked to.
- **Post-quantum.** Falcon-512 signatures and NTRU key exchange via liboqs.
- **Keys stay separate from posting keys.** A Coppice account root comes from its own
  recovery phrase under an app namespace. Device keys are random. Cast-signing keys are
  never reused, as design rule 2 requires.

## What we found that blocks shipping

| Gap                                  | Detail                                                                                                                                                                                                                                                                                                  | Effect on us                                                                                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unaudited                            | The engine README says it is experimental cryptographic software: the wire format is a research candidate, with no security audit or proof of the whole design.                                                                                                                                         | This conflicts with our rule 1, "use a reviewed protocol." Ship only behind an explicit beta label and risk acceptance, or wait for an audit.                                                                                 |
| No delivery server for third parties | Browsers deliver over HTTP (`/v2/coppice/delivery`, `/v2/coppice/owner/{route}`). The production service lives in Quorum's backend (`quorum-api`), which is not in this repo. The repo has only a test peer (`browser/client/examples/native_peer.rs`, in-memory) and a libp2p relay (`coppice-relay`). | We need Quilibrium to let us use their delivery service, or we need to host one: a persistent version of the test peer's HTTP layer over the engine's delivery service. The natural place is next to Amanda's Hypersnap node. |
| Safari and iOS not tested            | Only Chromium and Node have run the module. Firefox, Safari, storage quotas and eviction are listed as remaining work.                                                                                                                                                                                  | Most of our traffic is the iPhone PWA. We have to prove OPFS sync handles, Web Locks and the 8.3 MB module work in installed iOS PWAs before anyone relies on them.                                                           |
| Web key storage is weaker            | Any script running on our origin can use the master key (through XSS, a compromised dependency, or an extension). Restoring all of the origin's storage isn't detected. Evicted storage means a lost device.                                                                                            | We need a strict CSP on `/messages`, ideally a separate messaging origin with few dependencies, plus `navigator.storage.persist()` and a recovery flow for lost devices.                                                      |
| Owner availability                   | A conversation's owner (the device that created it) answers governance requests only while its page is open. Background hosting needs Web Push wakes.                                                                                                                                                   | One-to-one chats can send asynchronously from cached membership (`sync_before_send: false`), but changing devices waits for the owner. We'd need a push wake for owners.                                                      |
| Another recovery phrase              | The account root comes from a BIP39 seed. Users sign in with Farcaster, and their wallets won't hand us a seed.                                                                                                                                                                                         | Default to passkey-encrypted backup plus a wallet-signed binding (see Recovery and identity). A phrase stays optional.                                                                                                        |
| Size                                 | 8.3 MB (2.4 MB gzip) and about 0.5 s to start in Node.                                                                                                                                                                                                                                                  | Load it only on `/messages`, from the service worker cache.                                                                                                                                                                   |

We couldn't build the WebAssembly module here: the session couldn't download Rust's
`wasm32` target. GitHub Actions can, and step 1 sets that up.

## How it maps onto Homiehouse

| Coppice needs                                   | Homiehouse provides                                                                                                                                                                                                                                      |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application namespace                           | `lol.homiehouse.dm.v1`. It's permanent, because it's part of every account ID.                                                                                                                                                                           |
| Deployment ID                                   | One fixed nonzero ID per environment: production and preview.                                                                                                                                                                                            |
| Discovery service for signed account statements | `GET/POST /api/dm/accounts/{fid}`. It stores each signed statement in Postgres and rejects skipped, forked or rolled-back revisions.                                                                                                                     |
| Tying a Coppice account to a Farcaster account  | The user signs `{fid, coppiceAccount, rootPublicKey, deployment}` with their Farcaster auth (SIWF). The server stores it, and clients verify it before trusting a statement. Changing the binding shows a key-change warning (design doc, "Key change"). |
| Request proofs                                  | `/api/dm/*` writes require an account `request` proof. The server checks it with identity `verify_request` and records each nonce so it can't be reused.                                                                                                 |
| Delivery and owner routes                       | A delivery service that is credential-free and cross-origin isolated (Atomics fetch, no cookies). It's ours, next to the Hypersnap node, or Quilibrium's if they allow it.                                                                               |
| First contact                                   | Each device publishes an introduction offer through `/api/dm`. A sender's first message uses it, and the recipient accepts or blocks it (consent).                                                                                                       |
| Message bytes                                   | Opaque to Coppice. Our format is versioned JSON `{v:1, kind:'text', body, sentAt}`, with replies and reactions added later.                                                                                                                              |

## Recovery and identity

The Coppice recovery phrase restores the messaging **identity**: contacts keep recognizing
you, and you can add devices. It does not restore **messages**. History lives only on
devices and moves to a new device only through a history grant from a device that has it.

Users sign in with a wallet signature (SIWE), which proves control of an address but
gives us no secret to rebuild keys from. So we split the jobs:

| Job                                                     | Mechanism                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prove the messaging identity belongs to this person     | The wallet signs a binding of `{fid, address, coppiceAccount, rootPublicKey, deployment}`. Clients verify it against the address and FID they already know.                                                                                                                      |
| Restore the identity without a written phrase (default) | The phrase is generated on the device and encrypted with a passkey-derived key (WebAuthn PRF). Only the ciphertext is stored on our server. On iPhone the passkey syncs through iCloud Keychain, so restoring takes Face ID. Needs PRF support, which goes on the iOS test list. |
| A paper backup for people who want one                  | An optional "Show my recovery phrase" screen.                                                                                                                                                                                                                                    |
| Total loss (no phrase, passkey or device)               | Set messaging up again and sign a new binding with the same wallet. Contacts see "set up messaging again, confirmed by their wallet" instead of an unexplained key change. Old history is gone.                                                                                  |

**Not used:** deriving the seed from a wallet signature. Any site that gets the user to
sign the same message would get their messaging identity. Smart wallets and passkey
wallets also don't produce the same signature twice, so the phrase couldn't be rebuilt.

UI copy has to say plainly that old messages live on your devices (keep two if history
matters), and that a total loss means a fresh start.

## Phased plan

1. **Build and run locally.**
   - CI builds `coppice-client.wasm` and `coppice-verifier.wasm` from a pinned commit.
     It checks `engine-origin.json` and publishes them as artifacts. Nothing is served yet.
   - Run the repo's Node and headless-Chrome tests in CI against the test peer.
2. **Delivery.**
   - Decide between Quilibrium's service and our own (questions below).
   - If we host it: a small Rust service on the VPS with persistent storage, quotas and
     no cookies. Run it at a staging URL first.
3. **Prototype for Amanda only** (Chrome desktop first, then the iOS PWA).
   - Create an account and recovery phrase, bind it to her FID, and publish a statement.
   - Two of Amanda's own accounts message each other through `FixedAccounts::direct`.
   - Survive a reload, both tabs open, and a lost network on send.
   - Record exactly which iOS versions work.
4. **Private beta.**
   - First-contact consent and block.
   - Key-change warnings, device list and revoke.
   - Strict CSP or a separate origin for `/messages`.
   - Clear "beta, not audited" labeling.
5. **Wider release.** Only after an independent audit of the Coppice composition (or
   Quilibrium shipping it in production Quorum), and once the iOS questions are settled.

## Questions for Quilibrium

1. Can third-party Farcaster clients use Quorum's Coppice delivery service, or will the
   HTTP delivery server be open-sourced so we can host it next to a Hypersnap node?
2. Is `FIP-coppice-spec.md` the intended Hypersnap mailbox standard, so a Homiehouse
   user could message someone on another Hypersnap client?
3. Is a security audit planned, and are Safari and the iOS PWA on the browser test list?
