'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { AccountBar } from './AccountBar';
import { AgentChat } from './AgentChat';
import { EventsTracker } from './EventsTracker';
import { InputSheet } from './InputSheet';
import { Playbook } from './Playbook';
import { authClient } from './lib/auth-client';

/**
 * Sign-in comes first: the events tracker, input sheet and chat are shown only to a
 * signed-in person. The routes enforce the same rule (401 without a session); this is
 * the page's half.
 */
type View = 'events' | 'input' | 'playbook' | 'chat';
const NAV: { view: View; href: string; label: string }[] = [
  { view: 'events', href: '/', label: 'Events' },
  { view: 'input', href: '/input-sheet', label: 'Input sheet' },
  { view: 'playbook', href: '/playbook', label: 'Playbook' },
  { view: 'chat', href: '/chat', label: 'Ask Scout' },
];

export function HomeChat({ view = 'events' }: { view?: View }) {
  const router = useRouter();
  const { data, isPending } = authClient.useSession();

  if (isPending) return <Text type="supporting">Checking whether you are signed in…</Text>;

  if (!data) {
    return (
      <Card>
        <div className="flex flex-col gap-3">
          <Heading level={2}>
            {view === 'chat' ? 'Sign in to chat with Scout' : 'Sign in to see upcoming events'}
          </Heading>
          <Text type="supporting">
            Scout finds upcoming events that match your target industries and client profiles. You
            rate them and decide which to attend and who goes.
          </Text>
          <div>
            <Button label="Sign in" variant="primary" onClick={() => router.push('/sign-in')} />
          </div>
        </div>
      </Card>
    );
  }

  // Fills the rest of the screen, so the chat's own log scrolls and the page does not.
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Pages" className="flex flex-wrap items-center gap-4">
          {NAV.map((n) =>
            n.view === view ? (
              <span key={n.view} aria-current="page">
                <Text weight="semibold">{n.label}</Text>
              </span>
            ) : (
              <Link key={n.view} href={n.href}>
                {n.label}
              </Link>
            ),
          )}
        </nav>
        <AccountBar email={data.user.email} />
      </div>
      {view === 'chat' ? (
        <AgentChat />
      ) : view === 'input' ? (
        <InputSheet />
      ) : view === 'playbook' ? (
        <Playbook />
      ) : (
        <EventsTracker />
      )}
    </div>
  );
}
