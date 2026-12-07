/**
 * Link Up: start or join a live partner workout, then wait in the lobby until
 * the host starts. Opens from an invite link too: /partner?join=123456
 */

import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LinkUpLobby } from '@/components/social/LinkUpLobby';
import { LinkUpHero, LinkUpStart } from '@/components/social/LinkUpStart';
import { Button, IconButton } from '@/components/ui';
import { Screen, ScreenHeader } from '@/components/ui/Screen';
import { LINKUP_NAME } from '@/constants/social';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { useActiveLinkUp } from '@/lib/linkUp';
import { layout, makeStyles, space } from '@/theme';

export default function PartnerScreen() {
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { join } = useLocalSearchParams<{ join?: string }>();
  const active = useActiveLinkUp();

  return (
    <Screen>
      <ScreenHeader
        title={LINKUP_NAME}
        right={<IconButton icon="people-outline" label="Open Friends" onPress={() => router.push('/friends')} />}
      />
      {!userId ? (
        <ScrollView contentContainerStyle={[s.guest, { paddingBottom: insets.bottom + space.xxl }]}>
          <LinkUpHero />
          <Button
            label={`Create a free account to ${LINKUP_NAME}`}
            onPress={() => requireAccount(null, 'social')}
            style={s.guestBtn}
          />
        </ScrollView>
      ) : active ? (
        <LinkUpLobby userId={userId} sid={active.sessionId} code={active.code} pendingJoin={join} />
      ) : (
        <LinkUpStart userId={userId} initialCode={join} />
      )}
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  guest: { paddingHorizontal: layout.screenPad, paddingTop: space.sm },
  guestBtn: { marginTop: space.xxl },
}));
