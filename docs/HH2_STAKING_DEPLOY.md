# Deploying HH2 staking

Try the staking contract on Base Sepolia first with a throwaway test token, then deploy to Base mainnet with the real HH2 token. Nothing here changes the app until `NEXT_PUBLIC_HH2_STAKING_CONTRACT_ADDRESS` is set in Vercel.

> **Never put a Sepolia address in `NEXT_PUBLIC_HH2_STAKING_CONTRACT_ADDRESS`, not even in Preview.** The app only talks to Base mainnet and the real HH2 token, so people would be asked to approve real HH2 to the wrong address. The Sepolia trial happens entirely in the terminal.

## Before you start

- Install Foundry: <https://getfoundry.sh>. Open a new terminal afterwards. If `forge` or `foundryup` still isn't found, add Foundry to your PATH (the colon after `$PATH` matters):

  ```sh
  echo 'export PATH="$PATH:$HOME/.foundry/bin"' >> ~/.bashrc
  source ~/.bashrc
  ```

- Run every command below from the root of an up-to-date `homiehouse` checkout (the folder with `foundry.toml`). Start with `forge test`; every test should pass.
- Use a separate test wallet for Base Sepolia, not the wallet that holds real HH2 or the treasury.
- Get free Base Sepolia ETH, once you have the test wallet's address (below), from a faucet listed at <https://docs.base.org/base-chain/network-information/network-faucets>. Some faucets need mainnet ETH or past activity in the wallet, so a brand-new wallet is refused; try another on the list.
- Know your Farcaster FID (the app records stakes by FID).

Create a new test wallet in Foundry's encrypted keystore. It asks you to choose a password and prints the address. You'll need that password for each command that sends a transaction:

```sh
mkdir -p ~/.foundry/keystores
cast wallet new ~/.foundry/keystores hh2-test
```

If you already have a test wallet, import it instead with `cast wallet import hh2-test --interactive`, which asks for its private key. Never paste a private key into a chat or a file.

Set a few shell variables. Replace the whole value after `=`, with no angle brackets or spaces. They only last for this terminal window, so set them again (including `TOKEN` and `STAKING` from later steps) if you open a new one:

```sh
export RPC=https://sepolia.base.org
export ME=0xYourTestWalletAddress
export FID=YourFarcasterFid
```

Check the setup before deploying:

```sh
cast chain-id --rpc-url $RPC
cast balance $ME --ether --rpc-url $RPC
```

The first must print `84532` (Base Sepolia). The second must be above 0; if not, use a faucet first.

## Practice chain (no faucet needed)

Foundry's `anvil` runs a throwaway chain on your computer, and lets you skip the 30-day lock. Run `anvil` in a second terminal tab and leave it open; closing it erases the chain. In your first tab:

```sh
export RPC=http://127.0.0.1:8545
cast rpc anvil_setBalance $ME 0x8AC7230489E80000 --rpc-url $RPC
```

That gives the test wallet 10 practice ETH. Now follow steps 1 to 4 below. Paste one command at a time: anything pasted after a command that asks for your password is typed in as the password.

Then skip 31 days, withdraw, and check that all 10,000 tHH2 came back:

```sh
cast rpc evm_increaseTime 2678400 --rpc-url $RPC
cast rpc evm_mine --rpc-url $RPC
```

```sh
cast send $STAKING "withdraw(uint256,uint256)" 1 $FID --rpc-url $RPC --account hh2-test
```

```sh
cast call $TOKEN "balanceOf(address)(uint256)" $ME --rpc-url $RPC
```

`cast` may show the early-withdraw refusal as `custom error 0x16b82bbe` instead of `StillLocked`.

## 1. Deploy the test token

`TestHH2` (symbol `tHH2`) is an 18-decimal token anyone can mint. It refuses to deploy on Base mainnet.

```sh
forge create contracts/testnet/TestHH2.sol:TestHH2 --rpc-url $RPC --account hh2-test --broadcast
```

Copy the `Deployed to` address from the output (not `Deployer` or `Transaction hash`), then mint yourself 10,000 tHH2:

```sh
export TOKEN=0xDeployedToAddress
cast send $TOKEN "mint(address,uint256)" $ME $(cast to-wei 10000) --rpc-url $RPC --account hh2-test
```

## 2. Deploy the staking contract

Keep `--constructor-args` last: it treats everything after it as a constructor argument.

```sh
forge create contracts/HH2Staking.sol:HH2Staking --rpc-url $RPC --account hh2-test --broadcast --constructor-args $TOKEN
```

Copy the new `Deployed to` address:

```sh
export STAKING=0xDeployedToAddress
```

Check it points at the test token (should print the `$TOKEN` address):

```sh
cast call $STAKING "token()(address)" --rpc-url $RPC
```

## 3. Try a stake

Approve exactly 200 tHH2, then stake it in the 30-day tier (tier 0). Wait for the first command to finish before running the second:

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

## If something fails

| Message | Likely cause and fix |
| --- | --- |
| `forge: command not found` | Foundry isn't on your PATH. Use the PATH fix under "Before you start", then run `foundryup` if `forge` is still missing. |
| `syntax error near unexpected token` | A placeholder still has angle brackets. Set the variable again with just the value. |
| `No such file or directory` for a contract, or "no contract found" | You're not in the repo root, or your checkout is old. Run `git pull` on `master`. |
| `insufficient funds for gas` | The test wallet has no Base Sepolia ETH. Mainnet ETH doesn't count. |
| `Dry run enabled, not broadcasting transaction` | `--broadcast` is missing, so nothing was deployed. |
| `Constructor argument count mismatch` | `--constructor-args` isn't last. Move it, with the token address, to the end of the command. |
| `MainnetNotAllowed` | `$RPC` points at Base mainnet. Set it to `https://sepolia.base.org`. |
| `InsufficientAllowance` | The approve step is missing or hasn't confirmed yet. Wait a few seconds, then stake again. |
| `InsufficientBalance` | The mint step didn't go through, or went to another address. |
| `InvalidAmount` | The stake is outside the tier's limits (200 to 5,000 for tier 0), or `$FID` is 0. |
| `nonce too low`, or `429` / rate limit | The public RPC is behind or busy. Wait a minute and retry. |
| A command complains about a missing or invalid address | A variable is empty. Check with `echo $ME $TOKEN $STAKING $FID`. |

Before repeating a deploy, check whether the first one worked: `cast code <address> --rpc-url $RPC` prints a long hex value if the contract exists and `0x` if it doesn't.

## 5. Base mainnet (later)

Only after the Sepolia checks pass:

1. Confirm the real HH2 token reports 18 decimals: `cast call 0x5C5F3618e82C4b32e26De858ca66331D9A722B07 "decimals()(uint8)" --rpc-url https://mainnet.base.org`.
2. Deploy `HH2Staking` to Base with `--rpc-url https://mainnet.base.org` and, at the very end of the command, `--constructor-args 0x5C5F3618e82C4b32e26De858ca66331D9A722B07`, from the wallet you choose for it. The contract has no owner, so the deploying wallet gets no special power.
3. Verify the source on BaseScan so anyone can read it.
4. Set `NEXT_PUBLIC_HH2_STAKING_CONTRACT_ADDRESS` in Vercel production and redeploy.
5. Stake a small amount from the app and check that it shows up with its boost.

Locks can't be ended early by anyone, including Homiehouse. Say so on the staking page before people confirm.
