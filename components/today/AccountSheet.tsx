/** Account sheet behind the avatar: friends and sign out. */

import { router } from 'expo-router';

import { ListRow, Txt } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { useAuth } from '@/lib/authContext';
import { setActiveLinkUp } from '@/lib/linkUp';
import { resetProgress } from '@/lib/progressData';
import { supabase } from '@/lib/supabase';
import { useWorkout } from '@/lib/workoutContext';
import { space } from '@/theme';

export function AccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { session } = useAuth();
  const { endWorkout } = useWorkout();

  const signOut = async () => {
    onClose();
    endWorkout(); // don't carry an unfinished workout into another account
    resetProgress();
    setActiveLinkUp(null);
    await supabase.auth.signOut();
    // app/_layout.tsx's auth listener sends the user to /login
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Account">
      <Txt variant="sub" tone="muted" style={{ marginBottom: space.sm }}>
        Signed in as {session?.user?.email ?? 'your account'}
      </Txt>
      <ListRow
        icon="people-outline"
        title="Friends"
        sub="Add friends and see who's training"
        onPress={() => { onClose(); router.push('/friends'); }}
      />
      <ListRow icon="log-out-outline" title="Sign out" tone="danger" divider={false} haptic="light" onPress={signOut} />
    </Sheet>
  );
}
