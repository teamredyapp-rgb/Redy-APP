/**
 * Link Up: start or join a live partner workout, then wait in the lobby until
 * the host starts. Opens from an invite link too: /partner?join=123456
 */

import { router, useLocalSearchParams } from 'expo-router';

import { LinkUpLobby } from '@/components/social/LinkUpLobby';
import { GuestLinkUp, LinkUpStart } from '@/components/social/LinkUpStart';
import { IconButton } from '@/components/ui';
import { Screen, ScreenHeader } from '@/components/ui/Screen';
import { LINKUP_NAME } from '@/constants/social';
import { useAuth } from '@/lib/authContext';
import { useActiveLinkUp } from '@/lib/linkUp';

export default function PartnerScreen() {
  const { userId } = useAuth();
  const { join } = useLocalSearchParams<{ join?: string }>();
  const active = useActiveLinkUp();
  const friends = <IconButton icon="people-outline" label="Open Friends" people onPress={() => router.push('/friends')} />;

  if (!userId) return <GuestLinkUp friends={friends} />;
  if (!active) return <LinkUpStart userId={userId} initialCode={join} friends={friends} />;
  return (
    <Screen>
      <ScreenHeader title={LINKUP_NAME} right={friends} />
      <LinkUpLobby userId={userId} sid={active.sessionId} code={active.code} pendingJoin={join} />
    </Screen>
  );
}
