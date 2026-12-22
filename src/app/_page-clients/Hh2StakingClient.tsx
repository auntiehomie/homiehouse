"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  useAccount,
  useChainId,
  usePublicClient,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { base } from "wagmi/chains";
import { formatUnits, parseUnits } from "viem";
import { useFarcasterAuth } from "@/lib/farcaster-auth";
import { getAuthHeaders, getStoredFid } from "@/lib/client-auth";
import {
  addPendingSync,
  findStakingEvent,
  isTxHash,
  readPendingSyncs,
  removePendingSync,
  type PendingStakeSync,
} from "@/lib/hh2-stake-sync";
import {
  HH2_STAKING_ABI,
  HH2_STAKING_ADDRESS,
  HH2_TOKEN_ABI,
  HH2_TOKEN_ADDRESS,
} from "@/lib/hh2-contracts";

/** Amanda, who runs Homiehouse and is looking for staking testers. */
const STAKING_CONTACT_FID = 3103;

interface StakingTier {
  id: string;
  name: string;
  lockDays: number;
  earningsMultiplier: number;
  minStake: number;
  maxStake: number;
  emoji: string;
  description: string;
}

interface ActiveStake {
  id: string;
  contract_stake_id: string;
  tier_id: string;
  amount: number;
  staked_at: string;
  unlocks_at: string;
  status: string;
  earnings_multiplier: number;
  bonus_earned: number;
}

const styles = {
  card: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "16px 18px",
  } as const,
  button: {
    padding: "8px 14px",
    borderRadius: 8,
    border: 0,
    background: "#a78bfa",
    color: "#fff",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
  } as const,
  input: {
    padding: "7px 10px",
    borderRadius: 8,
    background: "var(--bg)",
    border: "1px solid var(--border)",
    color: "var(--text-on-dark)",
  } as const,
  muted: { fontSize: 12, color: "var(--muted-on-dark)" } as const,
};

export default function Hh2StakingClient() {
  const { fid: userFid } = useFarcasterAuth();
  const { address } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId: base.id });
  const { switchChain, isPending: switching } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const [tiers, setTiers] = useState<StakingTier[]>([]);
  const [activeStakes, setActiveStakes] = useState<ActiveStake[]>([]);
  const [totalStaked, setTotalStaked] = useState(0);
  const [walletBurned, setWalletBurned] = useState(0);
  const [perkBurned, setPerkBurned] = useState(0);
  const [legacyStakeCount, setLegacyStakeCount] = useState(0);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [decimals, setDecimals] = useState(18);
  const [loading, setLoading] = useState(true);
  const [staking, setStaking] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingSyncs, setPendingSyncs] = useState<PendingStakeSync[]>([]);
  const [recovering, setRecovering] = useState<string | null>(null);
  const [recoverHash, setRecoverHash] = useState("");

  const fetchData = useCallback(async () => {
    const fid = userFid ?? getStoredFid();
    if (!fid) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/hh2-stake?fid=${fid}`, {
        headers: { ...(getAuthHeaders() ?? {}) },
      });
      const data = await res.json();
      if (!res.ok || !data.ok)
        throw new Error(data.error || "Could not load your stakes.");
      setTiers(data.tiers || []);
      setActiveStakes(data.activeStakes || []);
      setTotalStaked(data.totalStaked || 0);
      setWalletBurned(data.walletBurned || 0);
      setPerkBurned(data.perkBurned || 0);
      setLegacyStakeCount(data.legacyStakeCount || 0);
      setPendingSyncs(
        readPendingSyncs().filter((item) => item.fid === Number(fid)),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your stakes.");
    } finally {
      setLoading(false);
    }
  }, [userFid]);

  useEffect(() => {
    void fetchData();
    const refresh = () => {
      void fetchData();
    };
    window.addEventListener("hh2-updated", refresh);
    return () => window.removeEventListener("hh2-updated", refresh);
  }, [fetchData]);

  const fetchWalletBalance = useCallback(async () => {
    if (!address || !publicClient) {
      setBalance(null);
      return;
    }
    try {
      const [raw, tokenDecimals] = await Promise.all([
        publicClient.readContract({
          address: HH2_TOKEN_ADDRESS,
          abi: HH2_TOKEN_ABI,
          functionName: "balanceOf",
          args: [address],
        }),
        publicClient.readContract({
          address: HH2_TOKEN_ADDRESS,
          abi: HH2_TOKEN_ABI,
          functionName: "decimals",
        }),
      ]);
      setBalance(raw);
      setDecimals(Number(tokenDecimals));
    } catch {
      setBalance(null);
    }
  }, [address, publicClient]);

  useEffect(() => {
    void fetchWalletBalance();
  }, [fetchWalletBalance]);

  const sendSync = async (
    method: "POST" | "DELETE",
    body: Record<string, unknown>,
  ) => {
    const authHeaders = getAuthHeaders();
    if (!authHeaders)
      throw new Error(
        'Reconnect your social account, then press "Finish recording".',
      );
    const response = await fetch("/api/hh2-stake", {
      method,
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok || !result.ok)
      throw new Error(
        result.error || "The app could not record this transaction yet.",
      );
  };

  // Everything the app records comes from the confirmed event, so the same path
  // works right after staking, after a failed request, or from a pasted hash.
  const recordTransaction = async (item: PendingStakeSync) => {
    if (!HH2_STAKING_ADDRESS || !publicClient)
      throw new Error("On-chain staking is not enabled.");
    const receipt = await publicClient.waitForTransactionReceipt({
      hash: item.txHash,
      timeout: 30_000,
    });
    if (receipt.status !== "success") {
      removePendingSync(item.txHash);
      throw new Error(
        "That transaction failed on Base, so nothing was locked or withdrawn.",
      );
    }
    const event = findStakingEvent(
      receipt.logs,
      HH2_STAKING_ADDRESS,
      item.kind === "stake" ? "Staked" : "Withdrawn",
    );
    if (!event)
      throw new Error("No HH2 staking event was found in that transaction.");
    if (event.fid !== item.fid)
      throw new Error(
        `That transaction belongs to FID ${event.fid}, not the account you are signed in with.`,
      );
    if (item.kind === "stake") {
      const tier = tiers[event.tierIndex ?? -1];
      if (!tier)
        throw new Error(
          "Staking options have not loaded. Refresh and try again.",
        );
      await sendSync("POST", {
        action: "stake",
        fid: item.fid,
        walletAddress: event.account,
        txHash: item.txHash,
        tierId: tier.id,
        amount: Number(formatUnits(event.amount, 18)),
      });
    } else {
      await sendSync("DELETE", {
        fid: item.fid,
        walletAddress: event.account,
        contractStakeId: event.stakeId.toString(),
        txHash: item.txHash,
      });
    }
    removePendingSync(item.txHash);
    return event;
  };

  const handleRecover = async (item: PendingStakeSync) => {
    setRecovering(item.txHash);
    setError(null);
    setSuccess(null);
    try {
      const event = await recordTransaction(item);
      setSuccess(
        `Recorded your ${Number(formatUnits(event.amount, 18)).toLocaleString()} HH2 ${item.kind === "stake" ? "stake" : "withdrawal"}.`,
      );
      setRecoverHash("");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not record this transaction. Please try again.",
      );
    } finally {
      await fetchData();
      setRecovering(null);
    }
  };

  const handleStake = async (tier: StakingTier, amount: number) => {
    const fid = Number(userFid ?? getStoredFid());
    if (!fid || !address) {
      setError("Connect your social account and wallet before staking.");
      return;
    }
    if (!HH2_STAKING_ADDRESS) {
      setError(
        "On-chain staking is not enabled until the verified Base staking contract is configured.",
      );
      return;
    }
    if (chainId !== base.id) {
      setError("Switch your wallet to Base before staking.");
      return;
    }
    if (
      !Number.isInteger(amount) ||
      amount < tier.minStake ||
      amount > tier.maxStake
    ) {
      setError(
        `Enter a whole HH2 amount between ${tier.minStake} and ${tier.maxStake}.`,
      );
      return;
    }
    if (balance === null || parseUnits(String(amount), decimals) > balance) {
      setError(
        "Your connected wallet does not have enough HH2 for this stake.",
      );
      return;
    }
    const authHeaders = getAuthHeaders();
    if (!authHeaders) {
      setError("Reconnect your social account and try again.");
      return;
    }

    setStaking(tier.id);
    setError(null);
    setSuccess(null);
    try {
      const amountWei = parseUnits(String(amount), decimals);
      const approvalHash = await writeContractAsync({
        address: HH2_TOKEN_ADDRESS,
        abi: HH2_TOKEN_ABI,
        functionName: "approve",
        args: [HH2_STAKING_ADDRESS, amountWei],
        chainId: base.id,
      });
      const approval = await publicClient!.waitForTransactionReceipt({
        hash: approvalHash,
      });
      if (approval.status !== "success")
        throw new Error("The approval failed on Base. Nothing was locked.");

      const stakeHash = await writeContractAsync({
        address: HH2_STAKING_ADDRESS,
        abi: HH2_STAKING_ABI,
        functionName: "stake",
        args: [
          tiers.findIndex((item) => item.id === tier.id),
          amountWei,
          BigInt(fid),
        ],
        chainId: base.id,
      });
      const pending: PendingStakeSync = {
        kind: "stake",
        fid,
        txHash: stakeHash,
      };
      addPendingSync(pending);
      setPendingSyncs((items) => [...items, pending]);
      await recordTransaction(pending);
      setSuccess(
        `Locked ${amount.toLocaleString()} HH2 for ${tier.lockDays} days. Your learning rewards are boosted ${tier.earningsMultiplier}× while it is locked.`,
      );
      await Promise.all([fetchData(), fetchWalletBalance()]);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Staking failed. Please try again.",
      );
    } finally {
      setPendingSyncs(readPendingSyncs().filter((item) => item.fid === fid));
      setStaking(null);
    }
  };

  const handleWithdraw = async (stake: ActiveStake) => {
    const fid = Number(userFid ?? getStoredFid());
    if (!fid || !address || !HH2_STAKING_ADDRESS) return;
    if (chainId !== base.id) {
      setError("Switch your wallet to Base before withdrawing.");
      return;
    }
    setWithdrawing(stake.id);
    setError(null);
    setSuccess(null);
    try {
      const hash = await writeContractAsync({
        address: HH2_STAKING_ADDRESS,
        abi: HH2_STAKING_ABI,
        functionName: "withdraw",
        args: [BigInt(stake.contract_stake_id), BigInt(fid)],
        chainId: base.id,
      });
      const pending: PendingStakeSync = { kind: "withdraw", fid, txHash: hash };
      addPendingSync(pending);
      setPendingSyncs((items) => [...items, pending]);
      const event = await recordTransaction(pending);
      setSuccess(
        `Withdrew ${Number(formatUnits(event.amount, decimals)).toLocaleString()} HH2 to your wallet.`,
      );
      await Promise.all([fetchData(), fetchWalletBalance()]);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Withdrawal failed. Please try again.",
      );
    } finally {
      setPendingSyncs(readPendingSyncs().filter((item) => item.fid === fid));
      setWithdrawing(null);
    }
  };

  if (loading)
    return (
      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: 16, color: "var(--text-on-dark)" }}>
          HH2 Staking
        </h2>
        <div
          style={{
            ...styles.card,
            textAlign: "center" as const,
            ...styles.muted,
          }}
        >
          Loading staking options…
        </div>
      </section>
    );

  const onBase = chainId === base.id;
  const available =
    balance === null ? null : Number(formatUnits(balance, decimals));
  const now = Date.now();
  return (
    <section style={{ marginBottom: 28 }}>
      <h2
        style={{
          fontSize: 16,
          fontWeight: 700,
          color: "var(--text-on-dark)",
          margin: "0 0 14px",
        }}
      >
        🔒 HH2 Staking — Lock & boost your learning rewards
      </h2>
      <div
        style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap" }}
      >
        <div style={{ ...styles.card, flex: "1 1 140px" }}>
          <div style={styles.muted}>Wallet balance on Base</div>
          <strong style={{ color: "#fbbf24", fontSize: 18 }}>
            {available === null
              ? "Connect wallet"
              : `${available.toLocaleString(undefined, { maximumFractionDigits: 4 })} HH2`}
          </strong>
        </div>
        <div style={{ ...styles.card, flex: "1 1 140px" }}>
          <div style={styles.muted}>Currently locked</div>
          <strong style={{ color: "#a78bfa", fontSize: 18 }}>
            {totalStaked.toLocaleString()} HH2
          </strong>
        </div>
        <div style={{ ...styles.card, flex: "1 1 140px" }}>
          <div style={styles.muted}>Wallet HH2 burned</div>
          <strong style={{ color: "#f87171", fontSize: 18 }}>
            {walletBurned.toLocaleString(undefined, {
              maximumFractionDigits: 4,
            })}{" "}
            HH2
          </strong>
        </div>
        <div style={{ ...styles.card, flex: "1 1 140px" }}>
          <div style={styles.muted}>Burned through Homiehouse perks</div>
          <strong style={{ color: "#f87171", fontSize: 18 }}>
            {perkBurned.toLocaleString()} HH2
          </strong>
        </div>
      </div>

      <div
        role="note"
        style={{
          ...styles.card,
          marginBottom: 12,
          borderColor: "rgba(251,191,36,0.4)",
        }}
      >
        <strong style={{ color: "#fbbf24" }}>
          {HH2_STAKING_ADDRESS
            ? "Staking is in testing"
            : "Staking is in testing and isn\u2019t open here yet"}
        </strong>
        <p style={{ ...styles.muted, margin: "6px 0 10px" }}>
          The staking contract has not had an independent security review. A bug
          could lock your HH2 permanently, and Homiehouse can&apos;t pause the
          contract or recover your tokens. Only stake what you can afford to
          lose.
        </p>
        <p style={{ ...styles.muted, margin: 0 }}>
          Want to help test staking? Contact me first through{" "}
          <Link
            href={`/profile?fid=${STAKING_CONTACT_FID}`}
            style={{ color: "#c4b5fd", textDecoration: "underline" }}
          >
            my profile
          </Link>
          : reply to one of my casts or mention me in yours.
        </p>
      </div>
      {HH2_STAKING_ADDRESS && !address && (
        <div style={{ ...styles.card, ...styles.muted, marginBottom: 12 }}>
          Connect your wallet to read your Base HH2 balance and stake tokens.
        </div>
      )}
      {HH2_STAKING_ADDRESS && address && !onBase && (
        <button
          onClick={() => switchChain({ chainId: base.id })}
          disabled={switching}
          style={{ ...styles.button, marginBottom: 12 }}
        >
          {switching ? "Switching…" : "Switch wallet to Base"}
        </button>
      )}

      {HH2_STAKING_ADDRESS &&
        pendingSyncs.map((item) => (
          <div
            key={item.txHash}
            role="status"
            style={{
              ...styles.card,
              marginBottom: 12,
              borderColor: "rgba(251,191,36,0.4)",
            }}
          >
            <strong style={{ color: "#fbbf24" }}>
              {item.kind === "stake" ? "Your stake" : "Your withdrawal"} still
              needs to be recorded
            </strong>
            <p style={{ ...styles.muted, margin: "6px 0 10px" }}>
              The transaction was sent on Base, but Homiehouse hasn&apos;t
              recorded it yet.{" "}
              {item.kind === "stake" ? "Don\u2019t stake again. " : ""}This
              doesn&apos;t send another transaction.
            </p>
            <button
              onClick={() => void handleRecover(item)}
              disabled={!!recovering || !!staking || !!withdrawing}
              style={styles.button}
            >
              {recovering === item.txHash ? "Recording…" : "Finish recording"}
            </button>
          </div>
        ))}

      {activeStakes.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <h3 style={{ fontSize: 13, color: "var(--muted-on-dark)" }}>
            Active on-chain stakes
          </h3>
          {activeStakes.map((stake) => {
            const unlocked = new Date(stake.unlocks_at).getTime() <= now;
            return (
              <div key={stake.id} style={{ ...styles.card, marginBottom: 8 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    alignItems: "center",
                  }}
                >
                  <strong style={{ color: "var(--text-on-dark)" }}>
                    {stake.amount.toLocaleString()} HH2 ·{" "}
                    {stake.earnings_multiplier}× boost
                  </strong>
                  {unlocked ? (
                    <button
                      onClick={() => void handleWithdraw(stake)}
                      disabled={!!withdrawing}
                      style={styles.button}
                    >
                      {withdrawing === stake.id ? "Withdrawing…" : "Withdraw"}
                    </button>
                  ) : (
                    <span style={styles.muted}>
                      {Math.ceil(
                        (new Date(stake.unlocks_at).getTime() - now) / 86400000,
                      )}
                      d remaining
                    </span>
                  )}
                </div>
                <div style={{ ...styles.muted, marginTop: 6 }}>
                  Unlocks {new Date(stake.unlocks_at).toLocaleDateString()} ·
                  contract stake #{stake.contract_stake_id}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {legacyStakeCount > 0 && (
        <div
          style={{
            ...styles.card,
            marginBottom: 12,
            borderColor: "rgba(251,191,36,0.35)",
          }}
        >
          <strong style={{ color: "#fbbf24" }}>
            Earlier virtual stakes updated
          </strong>
          <p style={{ ...styles.muted, marginBottom: 0 }}>
            {legacyStakeCount} earlier stake record
            {legacyStakeCount === 1 ? " was" : "s were"} app-only and did not
            lock wallet HH2. They no longer reduce your claimable app rewards.
            New stakes will lock tokens on Base.
          </p>
        </div>
      )}

      {HH2_STAKING_ADDRESS && (
        <div style={{ display: "grid", gap: 10 }}>
          {tiers.map((tier) => (
            <StakingTierCard
              key={tier.id}
              tier={tier}
              busy={!!staking}
              onStake={(amount) => void handleStake(tier, amount)}
              available={available}
            />
          ))}
        </div>
      )}

      {HH2_STAKING_ADDRESS && (
        <details style={{ ...styles.card, marginTop: 10 }}>
          <summary style={{ ...styles.muted, cursor: "pointer" }}>
            Staked, but it isn&apos;t showing here?
          </summary>
          <p style={{ ...styles.muted, margin: "10px 0" }}>
            Paste the stake&apos;s transaction hash from your wallet or
            BaseScan. It has to be a stake made with this account&apos;s FID.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              aria-label="Stake transaction hash"
              placeholder="0x…"
              value={recoverHash}
              onChange={(event) => setRecoverHash(event.target.value.trim())}
              style={{ ...styles.input, flex: "1 1 220px", minWidth: 0 }}
            />
            <button
              disabled={!isTxHash(recoverHash) || !!recovering}
              style={{
                ...styles.button,
                opacity: !isTxHash(recoverHash) || recovering ? 0.55 : 1,
              }}
              onClick={() => {
                const fid = Number(userFid ?? getStoredFid());
                if (!fid) {
                  setError("Connect your social account first.");
                  return;
                }
                if (isTxHash(recoverHash))
                  void handleRecover({
                    kind: "stake",
                    fid,
                    txHash: recoverHash,
                  });
              }}
            >
              {recovering === recoverHash && recovering
                ? "Recording…"
                : "Find my stake"}
            </button>
          </div>
        </details>
      )}
      <div
        style={{
          ...styles.card,
          marginTop: 14,
          background: "rgba(239,68,68,0.06)",
          borderColor: "rgba(239,68,68,0.15)",
        }}
      >
        <span style={{ fontSize: 12, color: "#fca5a5" }}>
          10% of Homiehouse shop purchases are burned. You can also burn
          wallet-held HH2 separately below. Staked HH2 is held by the staking
          contract until its lock ends.
        </span>
      </div>
      {error && (
        <div
          role="alert"
          style={{
            marginTop: 10,
            padding: 10,
            borderRadius: 10,
            background: "rgba(239,68,68,0.08)",
            color: "#fca5a5",
            fontSize: 12,
          }}
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          style={{
            marginTop: 10,
            padding: 10,
            borderRadius: 10,
            background: "rgba(34,197,94,0.08)",
            color: "#86efac",
            fontSize: 12,
          }}
        >
          {success}
        </div>
      )}
    </section>
  );
}

function StakingTierCard({
  tier,
  busy,
  available,
  onStake,
}: {
  tier: StakingTier;
  busy: boolean;
  available: number | null;
  onStake: (amount: number) => void;
}) {
  const [input, setInput] = useState(String(tier.minStake));
  const [unlockDate, setUnlockDate] = useState<string | null>(null);
  const [understood, setUnderstood] = useState(false);
  const amount = Number(input);
  const inRange =
    input !== "" &&
    Number.isInteger(amount) &&
    amount >= tier.minStake &&
    amount <= tier.maxStake;
  const enough = available !== null && amount <= available;
  const ready = inRange && enough && !busy;
  const closeReview = () => {
    setUnlockDate(null);
    setUnderstood(false);
  };
  const review = () => {
    setUnderstood(false);
    setUnlockDate(
      new Date(Date.now() + tier.lockDays * 86400000).toLocaleDateString(
        undefined,
        { year: "numeric", month: "long", day: "numeric" },
      ),
    );
  };
  return (
    <div style={styles.card}>
      <strong style={{ color: "var(--text-on-dark)" }}>
        {tier.emoji} {tier.name}
      </strong>
      <p style={{ ...styles.muted, margin: "6px 0" }}>{tier.description}</p>
      <span style={styles.muted}>
        Min {tier.minStake.toLocaleString()} · Max{" "}
        {tier.maxStake.toLocaleString()} · {tier.earningsMultiplier}× learning
        rewards · can&apos;t be ended early
      </span>
      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "center",
          marginTop: 10,
          flexWrap: "wrap",
        }}
      >
        <input
          aria-label={`HH2 amount for ${tier.name}`}
          type="number"
          inputMode="numeric"
          step="1"
          min={tier.minStake}
          max={tier.maxStake}
          value={input}
          disabled={busy}
          onChange={(event) => {
            setInput(event.target.value);
            closeReview();
          }}
          style={{ ...styles.input, width: 120 }}
        />
        {!unlockDate && (
          <button
            onClick={review}
            disabled={!ready}
            style={{ ...styles.button, opacity: ready ? 1 : 0.55 }}
          >
            Review stake
          </button>
        )}
        {!inRange && (
          <span style={{ ...styles.muted, color: "#fca5a5" }}>
            Enter a whole number from {tier.minStake.toLocaleString()} to{" "}
            {tier.maxStake.toLocaleString()}.
          </span>
        )}
        {inRange && available !== null && !enough && (
          <span style={{ ...styles.muted, color: "#fca5a5" }}>
            Wallet balance is below this amount.
          </span>
        )}
      </div>
      {unlockDate && (
        <div
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 10,
            border: "1px solid rgba(251,191,36,0.4)",
            background: "rgba(251,191,36,0.06)",
          }}
        >
          <strong style={{ color: "#fbbf24" }}>
            Lock {amount.toLocaleString()} HH2 until about {unlockDate}?
          </strong>
          <p style={{ ...styles.muted, margin: "8px 0" }}>
            Nobody can end this early, including Homiehouse. To withdraw,
            you&apos;ll need this same wallet, this same account, and a little
            ETH on Base for the network fee. HH2 may be worth less, or nothing,
            when it unlocks.
          </p>
          <label
            style={{
              ...styles.muted,
              display: "flex",
              gap: 8,
              alignItems: "flex-start",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={understood}
              disabled={busy}
              onChange={(event) => setUnderstood(event.target.checked)}
            />
            I understand this is in testing and has not been security reviewed,
            and that I can&apos;t get this HH2 back for {tier.lockDays} days.
          </label>
          <div
            style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}
          >
            <button
              onClick={() => {
                onStake(amount);
                closeReview();
              }}
              disabled={!ready || !understood}
              style={{
                ...styles.button,
                opacity: ready && understood ? 1 : 0.55,
              }}
            >
              Approve &amp; stake HH2
            </button>
            <button
              onClick={closeReview}
              disabled={busy}
              style={{
                ...styles.button,
                background: "transparent",
                border: "1px solid var(--border)",
                color: "var(--text-on-dark)",
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {busy && (
        <p role="status" style={{ ...styles.muted, margin: "10px 0 0" }}>
          Your wallet will ask you to confirm twice: first the approval, then
          the stake.
        </p>
      )}
    </div>
  );
}
