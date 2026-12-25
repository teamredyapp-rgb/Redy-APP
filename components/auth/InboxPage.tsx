/** "Check your inbox": what an email from Redy is for, and sending it again. */

import type { ReactNode } from 'react';

import { Button, Txt } from '@/components/ui';
import { AuthPage, type AuthLink } from './AuthPage';
import { ResendRow } from './pieces';

export function InboxPage({ email, next, notice, resend, action, links }: {
  email: string;
  /** What to do with the link: "Tap it, then come back here." */
  next: string;
  notice?: ReactNode;
  resend: { countdown: number; busy: boolean; onPress: () => void };
  action: { label: string; onPress: () => void };
  links?: readonly AuthLink[];
}) {
  return (
    <AuthPage
      pass={{ icon: 'mail-outline', note: 'On its way', name: 'Your link', top: 37 }}
      end={258}
      title="Check your inbox"
      size={92}
      sub={<>We sent a link to <Txt variant="bodyStrong" tone="soft" style={{ lineHeight: 24 }}>{email}</Txt>. {next}</>}
      footer={<>{notice}<Button label={action.label} onPress={action.onPress} /></>}
      links={links}
    >
      <ResendRow hint="Nothing there?" {...resend} />
    </AuthPage>
  );
}

