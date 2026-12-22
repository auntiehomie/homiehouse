# HH2 staking contract

`HH2Staking.sol` is the on-chain escrow used by Homiehouse's HH2 staking UI. It is non-upgradeable and has no owner or privileged withdrawal path. It holds HH2 until each user's selected lock period ends.

## Deployment

| | |
| --- | --- |
| Network | Base mainnet (chain id 8453) |
| Address | `0xB851cAE0c59ccc25c0385b522dE8DB01c370Fa1c` |
| Token | `0x5C5F3618e82C4b32e26De858ca66331D9A722B07` (HH2) |
| Deployed | 2026-12-21, tx `0xe2636025ca755d6f50276f9ffca94ec2d8c179aa0074f517f4249269b3721505` |
| First test stake | 200 HH2, 30-day tier, stake id 1, tx `0xd91206f7abbfe72fb9c9e45c845ecc7002e3c097905e40b757985fc5df12114b` |

The app does not use it yet: `NEXT_PUBLIC_HH2_STAKING_CONTRACT_ADDRESS` stays unset until the source is verified and the withdrawal path has been checked against the real HH2 token.

## Test harness

The Foundry suite uses an in-repo mock ERC-20; it does not require a fork, RPC URL, wallet, or `forge-std` dependency. Its 18-decimal mock matches the units used by the staking tier bounds.

```sh
forge test -vvv
```

The tests cover constructor validation, tier minimum/maximum amounts, token custody, insufficient allowance/balance, fee-on-transfer rejection, reentrancy rejection, FID and caller checks, expected stake/withdraw events, early-withdraw rejection, exact-maturity withdrawal, and repeat-withdraw rejection. Foundry advances block time locally for lock-period tests.

Before any deployment, also confirm the production HH2 token reports 18 decimals; the contract's bounds use `ether` units.

Step-by-step deploy commands, including a Base Sepolia trial with the throwaway `testnet/TestHH2.sol` token, are in `docs/HH2_STAKING_DEPLOY.md`.

Before enabling the staking UI:

1. Compile and review the contract, then deploy it to Base with the HH2 token address `0x5C5F3618e82C4b32e26De858ca66331D9A722B07`.
2. Verify the deployed source on BaseScan and confirm the token and tier bounds.
3. Set `NEXT_PUBLIC_HH2_STAKING_CONTRACT_ADDRESS` to the verified address in the Homiehouse deployment environment.
4. Confirm allowance, stake, early-withdraw rejection, and mature withdrawal on Base Sepolia before production use.

The app's stake ledger verifies successful contract events before it applies a learning multiplier. The user must first approve the exact HH2 stake amount in their wallet; the contract never requests an unlimited approval.
