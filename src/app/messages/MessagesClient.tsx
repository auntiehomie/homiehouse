'use client';

import { useEffect, useRef, useState } from 'react';
import AppIcon from '@/components/AppIcon';
import { useFarcasterAuth } from '@/lib/farcaster-auth';

/**
 * Private messages: a list of conversations and a pencil button to start a
 * new one. Encrypted delivery isn't enabled in this client yet (it needs a
 * Hypersnap node with encrypted mailboxes plus device-key setup), so the
 * list is empty and Send stays off. Routing diagnostics and the encryption
 * test live on /messages/prototype, away from this screen.
 */
const MESSAGING_ENABLED = false;

type Person = {
  fid: number;
  username?: string;
  display_name?: string;
  pfp_url?: string;
};

export type Conversation = {
  id: string;
  with: Person;
  lastMessage: string;
  updatedAt: string;
  unread?: boolean;
};

const fieldStyle = {
  display: 'block', width: '100%', boxSizing: 'border-box', padding: 12,
  background: 'var(--surface)', color: 'inherit', border: '1px solid var(--border)',
  borderRadius: 10, font: 'inherit',
} as const;

const mutedStyle = { color: 'var(--muted-on-dark)', fontSize: 14, lineHeight: 1.5 } as const;

function displayName(person: Person): string {
  return person.display_name || (person.username ? `@${person.username}` : `FID ${person.fid}`);
}

function Avatar({ person, size = 44 }: { person: Person; size?: number }) {
  const initial = (person.display_name || person.username || '?').charAt(0).toUpperCase();
  return person.pfp_url
    ? <img src={person.pfp_url} alt="" width={size} height={size} style={{ borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
    : <span aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--surface)', border: '1px solid var(--border)', fontWeight: 700 }}>{initial}</span>;
}

function shortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function ConversationList({ conversations }: { conversations: Conversation[] }) {
  if (conversations.length === 0) {
    return <div style={{ textAlign: 'center', padding: '48px 16px' }}>
      <AppIcon name="messages" width={36} height={36} style={{ color: 'var(--muted-on-dark)' }} />
      <p style={{ fontWeight: 600, margin: '12px 0 4px' }}>No messages yet</p>
      <p style={{ ...mutedStyle, margin: 0 }}>
        {MESSAGING_ENABLED
          ? 'Tap the pencil to start a conversation.'
          : 'Private messaging isn’t turned on yet. Your conversations will show up here once it is.'}
      </p>
    </div>;
  }
  return <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
    {conversations.map((conversation) => (
      <li key={conversation.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 4px', borderBottom: '1px solid var(--border)' }}>
        <Avatar person={conversation.with} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontWeight: conversation.unread ? 700 : 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {displayName(conversation.with)}
            </span>
            <span style={{ ...mutedStyle, fontSize: 12, flexShrink: 0 }}>{shortTime(conversation.updatedAt)}</span>
          </div>
          <div style={{ ...mutedStyle, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {conversation.lastMessage}
          </div>
        </div>
      </li>
    ))}
  </ul>;
}

function NewMessage({ initialRecipientFid, onClose }: { initialRecipientFid: number | null; onClose: () => void }) {
  const { fid } = useFarcasterAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Person[]>([]);
  const [recipient, setRecipient] = useState<Person | null>(
    initialRecipientFid ? { fid: initialRecipientFid } : null,
  );
  const [message, setMessage] = useState('');
  const messageRef = useRef<HTMLTextAreaElement>(null);

  // Fill in the name and picture for a recipient opened from a profile link.
  useEffect(() => {
    if (!initialRecipientFid) return;
    let cancelled = false;
    fetch(`/api/profile?fid=${initialRecipientFid}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const user = data?.user;
        if (!cancelled && user) {
          setRecipient((current) => (current?.fid === initialRecipientFid
            ? { fid: initialRecipientFid, username: user.username, display_name: user.display_name, pfp_url: user.pfp_url }
            : current));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [initialRecipientFid]);

  // Search people by username or name as the "To" field is typed.
  useEffect(() => {
    const term = query.trim().replace(/^@/, '');
    if (recipient || term.length < 2 || /^\d+$/.test(term)) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search-users?q=${encodeURIComponent(term)}`);
        const data = await response.json();
        if (!cancelled) setResults(Array.isArray(data.users) ? data.users.slice(0, 6) : []);
      } catch {
        if (!cancelled) setResults([]);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, recipient]);

  function choose(person: Person) {
    setRecipient(person);
    setQuery('');
    setResults([]);
    messageRef.current?.focus();
  }

  const typedFid = /^\d+$/.test(query.trim()) ? Number(query.trim()) : null;
  const isSelf = recipient !== null && recipient.fid === fid;
  const canSend = MESSAGING_ENABLED && !!fid && recipient !== null && !isSelf && message.trim().length > 0;

  return <section aria-labelledby="new-message-heading">
    <header style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
      <button type="button" className="btn" onClick={onClose} aria-label="Back to messages" style={{ padding: 8, lineHeight: 0 }}>
        <AppIcon name="back" width={20} height={20} />
      </button>
      <h1 id="new-message-heading" style={{ margin: 0, fontSize: 22 }}>New message</h1>
    </header>

    <label htmlFor="message-to" style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>To</label>
    {recipient ? (
      <div style={{ ...fieldStyle, display: 'flex', alignItems: 'center', gap: 10, padding: 8 }}>
        <Avatar person={recipient} size={32} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ fontWeight: 600 }}>{displayName(recipient)}</span>
          {recipient.username && recipient.display_name && (
            <span style={{ ...mutedStyle, marginLeft: 6 }}>@{recipient.username}</span>
          )}
        </span>
        <button type="button" onClick={() => setRecipient(null)} aria-label="Remove recipient" style={{ background: 'none', border: 0, color: 'inherit', padding: 6, cursor: 'pointer', lineHeight: 0 }}>
          <AppIcon name="close" width={18} height={18} />
        </button>
      </div>
    ) : (
      <>
        <input
          id="message-to"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by @username or FID"
          autoComplete="off"
          autoCapitalize="none"
          autoFocus
          style={fieldStyle}
        />
        {(results.length > 0 || (typedFid !== null && typedFid > 0)) && (
          <ul role="listbox" aria-label="People" style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
            {typedFid !== null && typedFid > 0 && (
              <li>
                <button type="button" onClick={() => choose({ fid: typedFid })} style={{ width: '100%', textAlign: 'left', background: 'none', border: 0, color: 'inherit', padding: '10px 12px', cursor: 'pointer' }}>
                  Message FID {typedFid}
                </button>
              </li>
            )}
            {results.map((person) => (
              <li key={person.fid}>
                <button type="button" onClick={() => choose(person)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', background: 'none', border: 0, color: 'inherit', padding: '8px 12px', cursor: 'pointer' }}>
                  <Avatar person={person} size={32} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ fontWeight: 600 }}>{person.display_name || person.username}</span>
                    {person.username && <span style={{ ...mutedStyle, marginLeft: 6 }}>@{person.username}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </>
    )}
    {isSelf && <p role="alert" style={{ ...mutedStyle, margin: '6px 0 0' }}>Choose someone other than yourself.</p>}

    <label htmlFor="message-body" style={{ display: 'block', fontWeight: 600, margin: '18px 0 6px' }}>Message</label>
    <textarea
      id="message-body"
      ref={messageRef}
      value={message}
      onChange={(event) => setMessage(event.target.value)}
      rows={5}
      placeholder="Write a message"
      style={{ ...fieldStyle, resize: 'vertical' }}
    />

    <button type="button" className="btn primary" disabled={!canSend} style={{ marginTop: 14, width: '100%' }}>
      Send
    </button>
    {!MESSAGING_ENABLED && (
      <p style={{ ...mutedStyle, marginTop: 10, textAlign: 'center' }}>
        Private messaging isn’t turned on yet, so messages can’t be sent.
      </p>
    )}
    {MESSAGING_ENABLED && !fid && <p style={{ ...mutedStyle, marginTop: 10, textAlign: 'center' }}>Sign in to send messages.</p>}
  </section>;
}

export default function MessagesClient() {
  const [composing, setComposing] = useState(false);
  const [initialRecipientFid, setInitialRecipientFid] = useState<number | null>(null);
  // Conversation sync isn't built yet, so there is nothing to list.
  const conversations: Conversation[] = [];

  // A profile's "Message" button links here with ?recipient=<fid>.
  useEffect(() => {
    const recipient = new URLSearchParams(window.location.search).get('recipient');
    if (recipient && /^\d+$/.test(recipient) && Number(recipient) > 0) {
      setInitialRecipientFid(Number(recipient));
      setComposing(true);
    }
  }, []);

  function closeCompose() {
    setComposing(false);
    setInitialRecipientFid(null);
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  }

  if (composing) {
    return <NewMessage initialRecipientFid={initialRecipientFid} onClose={closeCompose} />;
  }

  return <section aria-labelledby="messages-heading">
    <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
      <h1 id="messages-heading" style={{ margin: 0, fontSize: 26 }}>Messages</h1>
      <button
        type="button"
        className="btn"
        onClick={() => setComposing(true)}
        aria-label="New message"
        title="New message"
        style={{ width: 44, height: 44, padding: 0, borderRadius: '50%', display: 'grid', placeItems: 'center' }}
      >
        <AppIcon name="cast" width={20} height={20} />
      </button>
    </header>
    <ConversationList conversations={conversations} />
  </section>;
}
