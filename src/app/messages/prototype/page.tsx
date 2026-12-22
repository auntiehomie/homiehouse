import type { Metadata } from 'next';
import AppShell from '@/components/AppShell';
import DirectMessagesE2EETest from './prototype-client';
import MailboxNodeSettings from './MailboxNodeSettings';

// Developer-only tools for private messaging. Not linked from the app.
export const metadata: Metadata = {
  title: 'Messaging developer tools',
  robots: { index: false, follow: false },
};

export default function DirectMessagesPrototypePage() {
  return <AppShell>
    <DirectMessagesE2EETest />
    <div style={{ maxWidth: 900, margin: '0 auto', paddingBottom: 24 }}>
      <MailboxNodeSettings />
    </div>
  </AppShell>;
}
