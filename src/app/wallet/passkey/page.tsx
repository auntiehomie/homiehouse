'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { formatEther, isAddress, parseEther, type Address } from 'viem';
import { useFarcasterAuth } from '@/lib/farcaster-auth';
import SignInButton from '@/components/SignInButton';
import {
  createPasskeyWallet,
  fetchWallet,
  forgetWallet,
  getBalance,
  recoverWithCode,
  saveWallet,
  sendEth,
  type NewWallet,
} from '@/lib/passkey-wallet/client';
import { recoveryCodeCheck, type PasskeyWalletRecord } from '@/lib/passkey-wallet/shared';

const enabled = process.env.NEXT_PUBLIC_PASSKEY_WALLET_ENABLED === '1';
const explorer = 'https://sepolia.basescan.org';

function message(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'NotAllowedError') return 'The passkey prompt was cancelled.';
    return error.message;
  }
  return 'Something went wrong.';
}

function parseAmount(value: string): bigint | null {
  const normalized = value.trim();
  if (!/^\d+(\.\d{1,18})?$/.test(normalized)) return null;
  try {
    const parsed = parseEther(normalized);
    return parsed > 0n ? parsed : null;
  } catch {
    return null;
  }
}

// ─── Create ──────────────────────────────────────────────────────────────────

function CreateWallet({ onSaved }: { onSaved: (record: PasskeyWalletRecord) => void }) {
  const [draft, setDraft] = useState<NewWallet | null>(null);
  const [check, setCheck] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      setDraft(await createPasskeyWallet('HomieHouse wallet'));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      onSaved(await saveWallet(draft));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!draft) return;
    const text = [
      'HomieHouse wallet recovery code',
      '',
      draft.recoveryCode,
      '',
      `Wallet: ${draft.address}`,
      'Network: Base Sepolia (testnet)',
      '',
      'Anyone with this code can control the wallet. Keep it offline.',
      'HomieHouse does not have a copy and cannot reset it.',
    ].join('\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'homiehouse-wallet-recovery.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!draft) {
    return (
      <section style={cardStyle}>
        <h2 style={h2Style}>Make your own wallet</h2>
        <ol style={{ color: 'var(--muted-on-dark)', lineHeight: 1.6, paddingLeft: 20, margin: '0 0 16px' }}>
          <li>Your device makes a <strong>passkey</strong>. It unlocks the wallet with Face ID, a fingerprint or your device PIN.</li>
          <li>You get a <strong>recovery code</strong> in case you lose the passkey.</li>
          <li>Only you hold either one. HomieHouse can see your wallet&apos;s address, but it can&apos;t move your money.</li>
        </ol>
        <button type="button" disabled={busy} onClick={create} style={buttonStyle}>
          {busy ? 'Waiting for your passkey…' : 'Create my wallet'}
        </button>
        {error && <p role="alert" style={errorStyle}>{error}</p>}
      </section>
    );
  }

  const confirmed = check.trim().toUpperCase() === recoveryCodeCheck(draft.recoveryCode);
  return (
    <section style={cardStyle}>
      <h2 style={h2Style}>Save your recovery code</h2>
      <p style={mutedStyle}>
        This is the only way back in if you lose your passkey. Anyone who has it can control the wallet, so keep it somewhere offline. HomieHouse doesn&apos;t keep a copy.
      </p>
      <code style={{ display: 'block', padding: 14, borderRadius: 10, background: 'var(--bg-dark)', fontSize: 15, lineHeight: 1.7, wordBreak: 'break-word', margin: '12px 0' }}>
        {draft.recoveryCode}
      </code>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" onClick={download} style={secondaryButtonStyle}>Download</button>
        <button type="button" onClick={() => navigator.clipboard?.writeText(draft.recoveryCode)} style={secondaryButtonStyle}>Copy</button>
        <button type="button" onClick={() => window.print()} style={secondaryButtonStyle}>Print</button>
      </div>
      <label style={{ ...labelStyle, marginTop: 18 }}>
        To confirm you saved it, type the last group ({recoveryCodeCheck(draft.recoveryCode).length} characters)
        <input value={check} onChange={(event) => setCheck(event.target.value)} autoComplete="off" style={inputStyle} />
      </label>
      <button type="button" disabled={!confirmed || busy} onClick={save} style={{ ...buttonStyle, marginTop: 14, opacity: confirmed ? 1 : 0.55 }}>
        {busy ? 'Saving…' : "I've saved it, finish setup"}
      </button>
      {error && <p role="alert" style={errorStyle}>{error}</p>}
    </section>
  );
}

// ─── Wallet ──────────────────────────────────────────────────────────────────

function WalletView({ record, onChange }: { record: PasskeyWalletRecord; onChange: (record: PasskeyWalletRecord | null) => void }) {
  const [balance, setBalance] = useState<bigint | null>(null);
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState<'send' | 'recover' | 'forget' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [showRecovery, setShowRecovery] = useState(false);
  const [code, setCode] = useState('');

  const refresh = useCallback(() => {
    getBalance(record.address).then(setBalance).catch(() => setBalance(null));
  }, [record.address]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const value = parseAmount(amount);
  const canSend = isAddress(recipient) && value !== null && busy === null;

  async function send() {
    if (!canSend || value === null) return;
    setBusy('send');
    setError(null);
    setTxHash(null);
    try {
      setTxHash(await sendEth(record, recipient as Address, value));
      setAmount('');
      refresh();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(null);
    }
  }

  async function recover() {
    setBusy('recover');
    setError(null);
    try {
      const result = await recoverWithCode(record, code, 'HomieHouse wallet');
      setTxHash(result.transactionHash);
      setCode('');
      setShowRecovery(false);
      onChange({ ...record, credentialId: result.credentialId, publicKey: result.publicKey });
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(null);
    }
  }

  async function forget() {
    if (!window.confirm('Remove this wallet from HomieHouse? It keeps working on-chain with your passkey or recovery code, but you would need the address to find it again.')) return;
    setBusy('forget');
    try {
      await forgetWallet();
      onChange(null);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section style={cardStyle}>
      <div style={{ color: 'var(--muted-on-dark)', fontSize: 13, marginBottom: 6 }}>Your wallet · Base Sepolia</div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontFamily: 'monospace', fontSize: 15, wordBreak: 'break-all' }}>{record.address}</span>
        <button type="button" onClick={() => navigator.clipboard?.writeText(record.address)} style={smallButtonStyle}>Copy</button>
        <a href={`${explorer}/address/${record.address}`} target="_blank" rel="noreferrer" style={{ ...smallButtonStyle, textDecoration: 'none' }}>Explorer</a>
      </div>

      <div style={{ margin: '18px 0', padding: 16, borderRadius: 12, background: 'var(--bg-dark)' }}>
        <div style={{ color: 'var(--muted-on-dark)', fontSize: 13, marginBottom: 6 }}>Test ETH balance</div>
        <strong style={{ fontSize: 24 }}>
          {balance === null ? '…' : `${Number(formatEther(balance)).toFixed(5)} ETH`}
        </strong>
        <p style={{ ...mutedStyle, fontSize: 12, margin: '8px 0 0' }}>
          Testnet ETH has no real value. Get some from a Base Sepolia faucet, sent to the address above. Your first send also sets the wallet up on-chain, paid from this balance.
        </p>
      </div>

      <h3 style={{ fontSize: 15, margin: '0 0 12px' }}>Send test ETH</h3>
      <label style={labelStyle}>
        Recipient address
        <input value={recipient} onChange={(event) => setRecipient(event.target.value)} autoComplete="off" style={inputStyle} />
      </label>
      <label style={{ ...labelStyle, marginTop: 12 }}>
        Amount in ETH
        <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" autoComplete="off" style={inputStyle} />
      </label>
      <button type="button" disabled={!canSend} onClick={send} style={{ ...buttonStyle, marginTop: 14, opacity: canSend ? 1 : 0.55 }}>
        {busy === 'send' ? 'Confirm with your passkey…' : 'Send with passkey'}
      </button>

      {txHash && (
        <p role="status" style={{ color: '#86efac', fontSize: 13, overflowWrap: 'anywhere' }}>
          Confirmed. <a href={`${explorer}/tx/${txHash}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>View transaction</a>
        </p>
      )}
      {error && <p role="alert" style={errorStyle}>{error}</p>}

      <div style={{ borderTop: '1px solid var(--border)', marginTop: 22, paddingTop: 16 }}>
        {!showRecovery ? (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setShowRecovery(true)} style={secondaryButtonStyle}>Lost your passkey?</button>
            <button type="button" disabled={busy !== null} onClick={forget} style={secondaryButtonStyle}>Remove from HomieHouse</button>
          </div>
        ) : (
          <>
            <h3 style={{ fontSize: 15, margin: '0 0 8px' }}>Recover with your code</h3>
            <p style={mutedStyle}>
              Your device will make a new passkey, and your recovery code will switch the wallet over to it. The wallet needs a little test ETH to pay for this. The code stays on this device.
            </p>
            <label style={labelStyle}>
              Recovery code (HHW1-…)
              <input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="off" spellCheck={false} style={inputStyle} />
            </label>
            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              <button type="button" disabled={busy !== null || !code.trim()} onClick={recover} style={buttonStyle}>
                {busy === 'recover' ? 'Recovering…' : 'Make a new passkey'}
              </button>
              <button type="button" onClick={() => setShowRecovery(false)} style={secondaryButtonStyle}>Cancel</button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function PasskeyWalletPage() {
  const { isAuthenticated } = useFarcasterAuth();
  const [ready, setReady] = useState(false);
  const [record, setRecord] = useState<PasskeyWalletRecord | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => setReady(true), []);

  useEffect(() => {
    if (!ready || !isAuthenticated || !enabled) return;
    fetchWallet()
      .then(setRecord)
      .catch((err) => {
        setLoadError(message(err));
        setRecord(null);
      });
  }, [ready, isAuthenticated]);

  return (
    <main style={{ minHeight: '100svh', background: 'var(--bg-dark)', color: 'var(--text-on-dark)', padding: '24px 16px 100px' }}>
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <Link href="/wallet" style={{ color: 'var(--muted-on-dark)', fontSize: 14 }}>← Back to HH2 Wallet</Link>
        <header style={{ margin: '24px 0 18px' }}>
          <p style={{ color: 'var(--muted-on-dark)', fontSize: 12, fontWeight: 700, letterSpacing: 1, margin: '0 0 6px', textTransform: 'uppercase' }}>
            Preview · testnet
          </p>
          <h1 style={{ fontSize: 26, margin: 0 }}>HomieHouse Wallet</h1>
          <p style={{ ...mutedStyle, margin: '10px 0 0' }}>
            A Safe smart wallet that you unlock with a passkey. You hold the keys; HomieHouse never does.
          </p>
        </header>

        <div style={{ border: '1px solid rgba(251, 191, 36, .35)', background: 'rgba(251, 191, 36, .08)', borderRadius: 12, padding: 14, marginBottom: 18, color: 'var(--muted-on-dark)', fontSize: 13, lineHeight: 1.5 }}>
          Testnet only. Don&apos;t send real money or HH2 to this address yet.
        </div>

        {!enabled ? (
          <section style={cardStyle}>
            <h2 style={h2Style}>The wallet preview is turned off</h2>
            <p style={mutedStyle}>Set <code>NEXT_PUBLIC_PASSKEY_WALLET_ENABLED=1</code> and <code>PASSKEY_WALLET_BUNDLER_URL</code> in Vercel Preview, then redeploy.</p>
          </section>
        ) : !ready ? (
          <p style={mutedStyle}>Loading…</p>
        ) : !isAuthenticated ? (
          <section style={cardStyle}>
            <h2 style={h2Style}>Sign in to HomieHouse first</h2>
            <p style={{ ...mutedStyle, marginBottom: 14 }}>Your wallet is saved to your HomieHouse account so you can find it again.</p>
            <SignInButton />
          </section>
        ) : record === undefined ? (
          <p style={mutedStyle}>Loading your wallet…</p>
        ) : record === null ? (
          <>
            {loadError && <p role="alert" style={errorStyle}>{loadError}</p>}
            <CreateWallet onSaved={setRecord} />
          </>
        ) : (
          <WalletView record={record} onChange={setRecord} />
        )}
      </div>
    </main>
  );
}

const cardStyle: React.CSSProperties = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: 20 };
const h2Style: React.CSSProperties = { fontSize: 18, margin: '0 0 10px' };
const mutedStyle: React.CSSProperties = { color: 'var(--muted-on-dark)', lineHeight: 1.55, margin: 0 };

const buttonStyle: React.CSSProperties = {
  background: 'var(--btn-primary-bg)',
  color: 'var(--btn-primary-color)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  padding: '11px 16px',
  fontSize: 14,
  fontWeight: 700,
  cursor: 'pointer',
};

const secondaryButtonStyle: React.CSSProperties = { ...buttonStyle, background: 'transparent', color: 'var(--text-on-dark)' };
const smallButtonStyle: React.CSSProperties = { ...secondaryButtonStyle, padding: '5px 10px', fontSize: 12 };

const labelStyle: React.CSSProperties = { display: 'block', color: 'var(--muted-on-dark)', fontSize: 13 };

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  background: 'var(--bg-dark)',
  color: 'var(--text-on-dark)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  padding: '11px 12px',
  marginTop: 6,
  fontSize: 14,
};

const errorStyle: React.CSSProperties = { color: '#fca5a5', fontSize: 13, overflowWrap: 'anywhere' };
