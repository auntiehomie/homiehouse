# HomieHouse passkey wallet

**Status:** Prototype on Base Sepolia testnet at `/wallet/passkey`, behind `NEXT_PUBLIC_PASSKEY_WALLET_ENABLED=1` (Preview only). Needs device testing before any mainnet use.
**Decided:** 2026-12-19. Replaces the ZeroDev Wallet SDK spike (too expensive) and avoids Coinbase's Base Account and Smart Wallet contract (Amanda doesn't want to depend on Coinbase).

## What it is

Each person gets their own **Safe** smart account (Safe v1.4.1, ERC-4337 EntryPoint v0.7):

| Owner | What it is | Who holds it |
| --- | --- | --- |
| Passkey | A WebAuthn passkey made on this site, via Safe's audited WebAuthn shared signer | The person's device or password manager |
| Recovery key | A secp256k1 key, shown once as an `HHW1-…` recovery code | The person, offline |

The threshold is 1, so either owner can act alone. **No HomieHouse key is an owner.** The server stores only public data (`passkey_wallets`: address, the passkey's credential id and public key, the recovery key's address) so a signed-in person can find their wallet again.

Building blocks, all open source: Safe contracts and Safe's passkey module (`safe-modules`), viem for passkeys and ERC-4337, and `permissionless` (MIT) for the Safe account logic.

## How it works

- **Create:** the browser makes a passkey and a recovery key and works out the wallet's address (counterfactual; nothing on-chain yet). The person must save the recovery code and type its last group back. Only then does the browser `POST /api/wallet/passkey`. The server recomputes the address from the passkey and recovery address before saving it.
- **Fund and send:** the person sends Base Sepolia ETH to the address. The first send deploys the Safe and pays the gas from the wallet's own balance. The passkey signs every operation.
- **Recover:** the person enters their recovery code, and the browser makes a new passkey. The recovery key signs one operation that delegate-calls the shared signer's `configure` with the new key. (If the Safe was never deployed, the same operation deploys it with its original owners first.) After that, `PATCH /api/wallet/passkey` checks on-chain (`getConfiguration`) that the wallet really uses the new passkey before updating the record.
- **Forget:** `DELETE /api/wallet/passkey` removes the record. The wallet keeps working on-chain.

### Bundler

ERC-4337 operations go through a bundler. `PASSKEY_WALLET_BUNDLER_URL` (server only; it may hold an API key) must support **EntryPoint v0.7 on Base Sepolia**. The browser never sees the URL. `/api/wallet/bundler` proxies JSON-RPC with these rules:
- It needs a signed-in session with the `write:wallet` scope.
- It allows only the user-operation methods a wallet needs (`src/lib/passkey-wallet/bundler-policy.ts`).
- `eth_sendUserOperation` and `eth_estimateUserOperationGas` must come from the caller's own saved wallet, so nobody can use HomieHouse's bundler for other accounts.
- It is rate-limited to 30 sends and 900 reads per hour per account.

Options: a hosted bundler such as Pimlico or Alchemy (check their free tiers), or a self-hosted bundler, for example next to the Hypersnap node. There's no paymaster: users pay their own gas.

### Session scope

New scope `write:wallet`, given to wallet sign-ins and signer sessions. Sessions issued before this change must sign in again.

## Setup (Preview)

1. Choose a bundler for Base Sepolia that supports EntryPoint v0.7. Put its RPC URL in Vercel **Preview** as `PASSKEY_WALLET_BUNDLER_URL`.
2. Set `NEXT_PUBLIC_PASSKEY_WALLET_ENABLED=1` in Vercel Preview.
3. Redeploy, sign in, and open `/wallet/passkey`.
4. Create a wallet, save the recovery code, fund it from a Base Sepolia faucet, and send a tiny amount.
5. Test recovery: delete the passkey from the device (or use another device), then recover with the code.

The passkey is tied to the site it was made on (its RP ID). Each Vercel preview URL gets its own passkeys. For production, set `NEXT_PUBLIC_PASSKEY_RP_ID=homiehouse.app` **before** anyone creates a real wallet, because changing it later locks people out of their passkey (the recovery code still works).

## Before mainnet (production gate)

- Test on devices: iPhone Safari, the iOS app wrapper, desktop Chrome, and syncing passkeys between devices.
- Check whether Base Sepolia's RIP-7212 P-256 precompile is used, and how much passkey verification costs in gas.
- Get an independent review of the recovery operation (delegate-call to `configure`).
- Decide on recovery hardening. The recovery code is a full owner today. Options: a time delay on recovery, or trusted contacts (Safe social-recovery module).
- Consider adding a second passkey (Safe's per-passkey WebAuthn signer factory) so losing one device isn't a recovery event.
- Pin `NEXT_PUBLIC_PASSKEY_RP_ID` and choose a production bundler.
- Decide whether HomieHouse sponsors gas (paymaster) or users pay.
- Decide which network. Base is run by Coinbase. A Safe works on other networks too (Optimism, Ethereum), and HH2 is on Base today.

## Post-quantum

Passkeys (P-256) and Ethereum keys (secp256k1) aren't quantum-safe. Using a smart account is the upgrade path. A Safe's owners can be swapped and its modules changed, so when a post-quantum signature scheme is available as a Safe signer or module, people can add it and remove the old keys while keeping the same address. Track Ethereum's account-abstraction route (EIP-8141) and testnet post-quantum verifiers (for example ZKNox Falcon / ML-DSA), and revisit before mainnet.

## Files

- `src/lib/passkey-wallet/shared.ts`: constants, the recovery code format and validation
- `src/lib/passkey-wallet/client.ts`: create, send and recover (browser)
- `src/lib/passkey-wallet/server.ts`: storage and on-chain checks
- `src/lib/passkey-wallet/bundler-policy.ts`: the bundler proxy rules
- `src/app/api/wallet/passkey/route.ts`, `src/app/api/wallet/bundler/route.ts`
- `src/app/wallet/passkey/page.tsx`
- Tests: `__tests__/lib/passkey-wallet.test.ts`, `__tests__/api/passkey-wallet.test.ts`
