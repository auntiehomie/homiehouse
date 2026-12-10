'use client';

import { useEffect, useState } from 'react';
import { useFarcasterAuth } from '@/lib/farcaster-auth';
import {
  clearManualMailboxNode,
  findMailboxRoute,
  getManualMailboxNodeUrl,
  saveMailboxNodeUrl,
  type MailboxRoute,
} from '@/lib/hypersnap-mailbox';

const inputStyle = { display: 'block', width: '100%', boxSizing: 'border-box', padding: 12, margin: '8px 0', background: 'var(--surface)', color: 'inherit', border: '1px solid var(--border)', borderRadius: 8 } as const;

function hostOf(url: string): string {
  try { return new URL(url).host; } catch { return url; }
}

export default function MessagesClient() {
  const { fid } = useFarcasterAuth();
  const [recipientFid, setRecipientFid] = useState('');
  const [manualNode, setManualNode] = useState('');
  const [hasManualNode, setHasManualNode] = useState(false);
  const [nodeUrlMessage, setNodeUrlMessage] = useState<string | null>(null);
  const [route, setRoute] = useState<MailboxRoute | null>(null);

  async function reroute() {
    setRoute(null);
    setRoute(await findMailboxRoute());
  }

  useEffect(() => {
    const manual = getManualMailboxNodeUrl();
    setManualNode(manual ?? '');
    setHasManualNode(!!manual);
    const recipient = new URLSearchParams(window.location.search).get('recipient');
    if (recipient && /^\d+$/.test(recipient)) setRecipientFid(recipient);
    void reroute();
  }, []);

  async function saveManualNode() {
    if (!saveMailboxNodeUrl(manualNode)) {
      setNodeUrlMessage('Enter an HTTPS node URL. HTTP is allowed only for localhost.');
      return;
    }
    setManualNode(getManualMailboxNodeUrl() ?? manualNode);
    setHasManualNode(true);
    setNodeUrlMessage(null);
    await reroute();
  }

  async function useAutomaticRouting() {
    clearManualMailboxNode();
    setManualNode('');
    setHasManualNode(false);
    setNodeUrlMessage(null);
    await reroute();
  }

  const validRecipient = /^\d+$/.test(recipientFid) && Number(recipientFid) > 0;
  const selfMessage = validRecipient && Number(recipientFid) === fid;
  return <section aria-labelledby="messages-heading" style={{ display: 'grid', gap: 18 }}>
    <div className="surface" style={{ padding: 20 }}>
      <h1 id="messages-heading" style={{ marginTop: 0 }}>Private messages</h1>
      <p style={{ color: 'var(--muted-on-dark)', lineHeight: 1.6, marginBottom: 0 }}>
        Start and continue conversations here. Messages are planned to be encrypted on your device
        and carried by the best available Hypersnap node, chosen automatically.
      </p>
    </div>

    <div className="surface" style={{ padding: 20 }}>
      <h2 style={{ marginTop: 0 }}>Start a conversation</h2>
      <div role="status" aria-live="polite" style={{ marginBottom: 16, lineHeight: 1.6 }}>
        <strong>Route: </strong>
        {route === null && 'Finding the best Hypersnap node for encrypted mail…'}
        {route?.status === 'routed' && (
          <>
            {hostOf(route.url)} ({route.mode === 'manual' ? 'your node' : `automatic, ${route.latencyMs} ms`})
          </>
        )}
        {route?.status === 'none' && (
          route.mode === 'manual'
            ? `${hostOf(route.probes[0]?.url ?? manualNode)} (your node) does not support encrypted mailboxes`
            : `no node supports encrypted mailboxes yet (checked ${route.probes.length})`
        )}
        {route !== null && (
          <button className="btn" type="button" onClick={() => void reroute()} style={{ marginLeft: 10, padding: '4px 10px', fontSize: 13 }}>
            Check again
          </button>
        )}
      </div>

      <details open={hasManualNode}>
        <summary style={{ cursor: 'pointer', color: 'var(--muted-on-dark)', fontSize: 14 }}>
          {hasManualNode ? 'Using your own node' : 'Advanced: use a specific node'}
        </summary>
        <label htmlFor="mailbox-node-url" style={{ display: 'block', marginTop: 10 }}>Hypersnap node URL</label>
        <input
          id="mailbox-node-url"
          type="url"
          inputMode="url"
          autoComplete="url"
          value={manualNode}
          onChange={(event) => setManualNode(event.target.value)}
          placeholder="https://your-node.example"
          style={inputStyle}
        />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" type="button" onClick={() => void saveManualNode()}>
            Use this node
          </button>
          {hasManualNode && (
            <button className="btn" type="button" onClick={() => void useAutomaticRouting()}>
              Switch back to automatic
            </button>
          )}
        </div>
        <p style={{ color: 'var(--muted-on-dark)', fontSize: 13, lineHeight: 1.5 }}>
          Saved in this browser only. A node you set here replaces automatic routing.
        </p>
        {nodeUrlMessage && <p role="alert">{nodeUrlMessage}</p>}
      </details>
      <p style={{ color: 'var(--muted-on-dark)', fontSize: 13, lineHeight: 1.5 }}>
        Homiehouse checks the known Hypersnap nodes and picks the fastest one that supports
        encrypted mail. Your conversation then stays on that node; messages never go through
        Homiehouse&apos;s server.
      </p>

      <label htmlFor="message-recipient">Recipient FID</label>
      <input
        id="message-recipient"
        inputMode="numeric"
        value={recipientFid}
        onChange={(event) => setRecipientFid(event.target.value)}
        placeholder="Enter a recipient’s account ID"
        aria-describedby="message-recipient-help"
        style={inputStyle}
      />
      <p id="message-recipient-help" style={{ color: 'var(--muted-on-dark)', fontSize: 13 }}>
        Your account: {fid ? `FID ${fid}` : 'sign in to continue'}.
      </p>
      {recipientFid && !validRecipient && <p role="alert">Enter a valid positive FID.</p>}
      {selfMessage && <p role="alert">Choose another account to start a conversation.</p>}

      <button className="btn primary" type="button" disabled>
        Encrypted messaging is not available yet
      </button>

      {route?.status === 'none' && (
        <p style={{ marginTop: 18, color: 'var(--muted-on-dark)', lineHeight: 1.6 }}>
          <strong>No encrypted mailbox route yet.</strong>{' '}
          {route.mode === 'manual'
            ? 'Update your node, or switch back to automatic routing to use another one.'
            : 'Homiehouse will route automatically as soon as a Hypersnap node turns this on.'}{' '}
          This screen will not send message content through public casts or another messaging service.
        </p>
      )}
      {route?.status === 'routed' && (
        <p style={{ marginTop: 18, color: 'var(--muted-on-dark)', lineHeight: 1.6 }}>
          <strong>Encrypted mailbox route found.</strong>{' '}
          Device-key setup and encrypted conversation sync are not enabled in this Homiehouse
          client yet. The send action will remain unavailable until both are ready.
        </p>
      )}
    </div>
  </section>;
}
