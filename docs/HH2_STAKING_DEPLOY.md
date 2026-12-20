# Deploying HH2 staking

Try the staking contract on Base Sepolia first with a throwaway test token, then deploy to Base mainnet with the real HH2 token. Nothing here changes the app until `NEXT_PUBLIC_HH2_STAKING_CONTRACT_ADDRESS` is set in Vercel.

## Before you start

- Install Foundry: <https://getfoundry.sh>. Then run `forge test` in the repo root; every test should pass.
- Use a separate test wallet for Base Sepolia, not the wallet that holds real HH2 or the treasury.
- Get free Base Sepolia ETH from a faucet listed at <https://docs.base.org/base-chain/network-information/network-faucets>.
- Know your Farcaster FID (the app records stakes by FID).

Store the test wallet's key in Foundry's encrypted keystore, so it never sits in a file or your shell history:

```sh
cast wallet import hh2-test --interactive
```

Set a few shell variables (replace the values in angle brackets):

```sh
export RPC=https://sepolia.base.org
export ME=<your test wallet address>
export FID=<your Farcaster FID>
```

## 1. Deploy the test token

`TestHH2` (symbol `tHH2`) is an 18-decimal token anyone can mint. It refuses to deploy on Base mainnet.

```sh
forge create contracts/testnet/TestHH2.sol:TestHH2 --rpc-url $RPC --account hh2-test --broadcast
export TOKEN=<"Deployed to" address from the output>
cast send $TOKEN "mint(address,uint256)" $ME $(cast to-wei 10000) --rpc-url $RPC --account hh2-test
```

## 2. Deploy the staking contract

```sh
forge create contracts/HH2Staking.sol:HH2Staking --constructor-args $TOKEN --rpc-url $RPC --account hh2-test --broadcast
export STAKING=<"Deployed to" address from the output>
```

Check it points at the test token (should print the `$TOKEN` address):

```sh
cast call $STAKING "token()(address)" --rpc-url $RPC
```

## 3. Try a stake

Approve exactly 200 tHH2, then stake it in the 30-day tier (tier 0):

```sh
cast send $TOKEN "approve(address,uint256)" $STAKING $(cast to-wei 200) --rpc-url $RPC --account hh2-test
cast send $STAKING "stake(uint8,uint256,uint256)" 0 $(cast to-wei 200) $FID --rpc-url $RPC --account hh2-test
```

## 4. Check the results

| Check | Command | Expected |
| --- | --- | --- |
| Escrow holds the stake | `cast call $TOKEN "balanceOf(address)(uint256)" $STAKING --rpc-url $RPC` | `200000000000000000000` (200 tHH2) |
| Stake is recorded | `cast call $STAKING "stakes(address,uint256)(uint128,uint64,uint8,uint256,bool)" $ME 1 --rpc-url $RPC` | 200 tHH2, an unlock time about 30 days out, tier 0, your FID, `false` |
| Early withdraw is refused | `cast call $STAKING "withdraw(uint256,uint256)" 1 $FID --from $ME --rpc-url $RPC` | Reverts with `StillLocked` (this is a dry run; it spends no gas) |
| Too-small stake is refused | `cast call $STAKING "stake(uint8,uint256,uint256)" 0 $(cast to-wei 100) $FID --from $ME --rpc-url $RPC` | Reverts with `InvalidAmount` |

The mature withdrawal can't be tried on Sepolia without waiting 30 days. `forge test` covers it by moving the clock forward (`test_withdrawRejectsEarlyThenReturnsTokensAtExactMaturity` and `test_fullStakeFlowWithTestToken`). If you want to see it on Sepolia anyway, run the step below once the unlock time passes:

```sh
cast send $STAKING "withdraw(uint256,uint256)" 1 $FID --rpc-url $RPC --account hh2-test
```

## 5. Base mainnet (later)

Only after the Sepolia checks pass:

1. Confirm the real HH2 token reports 18 decimals: `cast call 0x5C5F3618e82C4b32e26De858ca66331D9A722B07 "decimals()(uint8)" --rpc-url https://mainnet.base.org`.
2. Deploy `HH2Staking` to Base with `--constructor-args 0x5C5F3618e82C4b32e26De858ca66331D9A722B07` and `--rpc-url https://mainnet.base.org`, from the wallet you choose for it. The contract has no owner, so the deploying wallet gets no special power.
3. Verify the source on BaseScan so anyone can read it.
4. Set `NEXT_PUBLIC_HH2_STAKING_CONTRACT_ADDRESS` in Vercel production and redeploy.
5. Stake a small amount from the app and check that it shows up with its boost.

Locks can't be ended early by anyone, including Homiehouse. Say so on the staking page before people confirm.
