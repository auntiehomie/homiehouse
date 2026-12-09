import type { Metadata } from 'next';
import Link from 'next/link';
import { USER_DATA } from '@/lib/user-data';

export const metadata: Metadata = {
  title: 'Your data on HomieHouse',
  description: 'You own your identity, your casts, and your keys. Here is what HomieHouse stores, and how to download or delete it.',
  alternates: { canonical: '/data' },
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold text-[var(--text-on-dark)]">{title}</h2>
      <div className="mt-3 space-y-3 leading-7 text-[var(--muted-on-dark)]">{children}</div>
    </section>
  );
}

export default function DataPage() {
  const deleted = USER_DATA.filter(entry => entry.disposition === 'delete');
  const kept = USER_DATA.filter(entry => entry.disposition === 'retain');

  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-16">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">Your data</p>
      <h1 className="mt-2 text-3xl font-bold text-[var(--text-on-dark)] sm:text-4xl">You own your data on HomieHouse</h1>
      <p className="mt-4 text-lg leading-8 text-[var(--muted-on-dark)]">
        HomieHouse is a client for the Hypersnap network. Your identity, casts, and keys belong to you, not to
        us. The few things we do store, you can download or delete at any time.
      </p>

      <Section title="Your identity and posts live on the network">
        <p>
          Your account ID is registered onchain to a wallet you control. Every cast, reply, like, follow, and
          profile change is a message signed with your keys and stored across independent Hypersnap nodes.
          HomieHouse reads and writes those messages; it does not own them.
        </p>
        <p>
          If HomieHouse went away tomorrow, your casts, followers, and profile would still be there, and any
          other compatible client could open them.
        </p>
      </Section>

      <Section title="Your keys">
        <p>
          <strong className="text-[var(--text-on-dark)]">Your wallet</strong> controls your account.
          HomieHouse never sees its recovery phrase or private key.
        </p>
        <p>
          <strong className="text-[var(--text-on-dark)]">An app signer</strong> is a separate key, created on
          your device, that lets HomieHouse post for you. It stays on your device. You can remove it with your
          wallet at any time, and HomieHouse can no longer post as you.
        </p>
        <p>
          <strong className="text-[var(--text-on-dark)]">Scheduled casts</strong> are the one exception: to post
          while you are away, we keep an encrypted copy of your signer key with that cast. We erase it as soon as
          the cast posts, fails, or is cancelled.
        </p>
      </Section>

      <Section title="What HomieHouse stores">
        <p>App data that makes HomieHouse work for you. Deleting your data removes:</p>
        <ul className="list-disc space-y-1 pl-6">
          {deleted.map(entry => <li key={entry.table}>{entry.label}</li>)}
        </ul>
        <p>
          We keep these after a delete, because they hold balances you earned or records of payments. They
          contain your account number, amounts, and transaction IDs, and they are included in your download:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          {kept.map(entry => <li key={entry.table}>{entry.label}</li>)}
        </ul>
      </Section>

      <Section title="What @thehomie remembers">
        <p>
          When you talk to @thehomie, it keeps a short summary of what you asked about so later answers fit you
          better. It may also index public casts for context.
        </p>
        <p>
          Reply <strong className="text-[var(--text-on-dark)]">@thehomie forget me</strong> and it erases that
          summary, removes your indexed casts, and stops learning about you. Reply{' '}
          <strong className="text-[var(--text-on-dark)]">@thehomie remember me</strong> to turn it back on.
          This works even if you have never used the HomieHouse app.
        </p>
      </Section>

      <Section title="Download or delete">
        <p>
          Go to <Link href="/settings#your-data" className="text-[var(--accent)]">Settings → Your data</Link>.
          <strong className="text-[var(--text-on-dark)]"> Download my data</strong> gives you a JSON file of
          everything listed above. <strong className="text-[var(--text-on-dark)]">Delete my HomieHouse data</strong>{' '}
          erases it, signs you out everywhere, and turns off @thehomie&apos;s memory of you.
        </p>
        <p>
          Deleting HomieHouse data does not delete your casts. They are signed messages on the network; delete
          individual casts from your profile, and other nodes will drop them too.
        </p>
      </Section>

      <Section title="Analytics">
        <p>
          We count page views and feature use with Vercel Web Analytics, which does not use cookies and keeps
          only aggregate counts.
        </p>
      </Section>
    </main>
  );
}
