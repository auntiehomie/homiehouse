'use client';

import { useEffect, useState } from 'react';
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

/**
 * Developer view of encrypted-mailbox routing: which Hypersnap node was
 * picked, and an override to pin a specific node. Kept off the main
 * Messages screen so people only see their conversations there.
 */
export default function MailboxNodeSettings() {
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

  return <section className="surface" aria-labelledby="mailbox-node-heading" style={{ padding: 20, marginTop: 24 }}>
    <h2 id="mailbox-node-heading" style={{ marginTop: 0 }}>Mailbox node routing</h2>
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
        {hasManualNode ? 'Using your own node' : 'Use a specific node'}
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
    <p style={{ color: 'var(--muted-on-dark)', fontSize: 13, lineHeight: 1.5, marginBottom: 0 }}>
      Homiehouse checks the known Hypersnap nodes and picks the fastest one that supports
      encrypted mail. A conversation then stays on that node; messages never go through
      Homiehouse&apos;s server.
    </p>
  </section>;
}
