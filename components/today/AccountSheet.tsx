/** Account sheet behind the avatar: friends, legal pages, sign out and account deletion. */

import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { ListRow, Txt } from '@/components/ui';
import { CLOSE_MS, Sheet } from '@/components/ui/Sheet';
import { deleteMyAccount, forgetAccountOnDevice } from '@/lib/accountDeletion';
import { exportMyData } from '@/lib/dataExport';
import { useAuth } from '@/lib/authContext';
import { setActiveLinkUp } from '@/lib/linkUp';
import { resetProgress } from '@/lib/progressData';
import { supabase } from '@/lib/supabase';
import { useWorkout } from '@/lib/workoutContext';
import { space } from '@/theme';

export function AccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { session } = useAuth();
  const { endWorkout } = useWorkout();
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const downloadData = async () => {
    if (exporting || !session?.user) return;
    setExporting(true);
    try {
      onClose();
      // The share sheet can't open over a modal that is still closing
      await new Promise(resolve => setTimeout(resolve, CLOSE_MS + 40));
      await exportMyData(session.user.id, session.user.email);
    } catch (e) {
      Alert.alert("Couldn't export your data", e instanceof Error ? e.message : 'Try again.');
    } finally {
      setExporting(false);
    }
  };

  const signOut = async () => {
    onClose();
    endWorkout(); // don't carry an unfinished workout into another account
    resetProgress();
    setActiveLinkUp(null);
    await supabase.auth.signOut();
    // app/_layout.tsx's auth listener sends the user to /login
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account and all your workouts, meals, check-ins, weight history, friends and progress. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete account', style: 'destructive', onPress: () => { void runDelete(); } },
      ],
    );
  };

  const runDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteMyAccount();
      endWorkout();
      resetProgress();
      setActiveLinkUp(null);
      onClose();
      // Sign out only once the sheet is gone; app/_layout.tsx then goes to /login
      await new Promise(resolve => setTimeout(resolve, CLOSE_MS + 40));
      await forgetAccountOnDevice();
    } catch (e) {
      Alert.alert("Couldn't delete your account", e instanceof Error ? e.message : 'Try again.');
    } finally {
      setDeleting(false);
    }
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
      <ListRow
        icon="document-text-outline"
        title="Terms of Service"
        onPress={() => { onClose(); router.push('/terms'); }}
      />
      <ListRow
        icon="shield-checkmark-outline"
        title="Privacy Policy"
        onPress={() => { onClose(); router.push('/privacy'); }}
      />
      <ListRow
        icon="accessibility-outline"
        title="Accessibility"
        onPress={() => { onClose(); router.push('/accessibility'); }}
      />
      <ListRow
        icon="information-circle-outline"
        title="Licences"
        onPress={() => { onClose(); router.push('/licences'); }}
      />
      <ListRow
        icon="download-outline"
        title={exporting ? 'Preparing…' : 'Download my data'}
        sub="Get a copy of your Redy data as a file"
        onPress={exporting ? undefined : downloadData}
      />
      <ListRow icon="log-out-outline" title="Sign out" tone="danger" haptic="light" onPress={signOut} />
      <ListRow
        icon="trash-outline"
        title={deleting ? 'Deleting…' : 'Delete account'}
        sub="Permanently remove your account and data"
        tone="danger"
        divider={false}
        haptic="light"
        onPress={deleting ? undefined : confirmDelete}
      />
    </Sheet>
  );
}
