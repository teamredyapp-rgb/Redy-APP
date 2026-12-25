/** Account sheet behind the level ring: who you are, friends, legal pages, your data, sign out and account deletion. */

import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Txt } from '@/components/ui';
import { Bar, Row, RowIcon } from '@/components/ui/figures';
import { CLOSE_MS, Sheet } from '@/components/ui/Sheet';
import { deleteMyAccount, forgetAccountOnDevice } from '@/lib/accountDeletion';
import { exportMyData } from '@/lib/dataExport';
import { useAuth } from '@/lib/authContext';
import { setActiveLinkUp } from '@/lib/linkUp';
import { resetCircle } from '@/lib/circle';
import { resetProgress, useProgress } from '@/lib/progressData';
import { fetchFriends, fetchMyIdentity } from '@/lib/social';
import { supabase } from '@/lib/supabase';
import { useWorkout } from '@/lib/workoutContext';
import { levelFromXP } from '@/lib/xp';
import { useTheme } from '@/theme';

/** Rows with one line of text. */
const SHORT_ROW = 52;

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export function AccountSheet({ visible, onClose, totalXP }: { visible: boolean; onClose: () => void; totalXP: number }) {
  const { c } = useTheme();
  const { session } = useAuth();
  const { data: progress } = useProgress();
  const { endWorkout } = useWorkout();
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [handle, setHandle] = useState<string | null>(null);
  const [friends, setFriends] = useState<{ added: number; requests: number } | null>(null);

  const uid = session?.user?.id;
  useEffect(() => {
    if (!visible || !uid) return;
    let cancelled = false;
    fetchMyIdentity(uid).then(me => { if (!cancelled) setHandle(me.handle); }).catch(() => {});
    fetchFriends()
      .then(list => {
        if (cancelled) return;
        setFriends({ added: list.filter(f => f.status === 'accepted').length, requests: list.filter(f => f.status === 'pending' && f.incoming).length });
      })
      .catch(() => {}); // the row keeps its general line
    return () => { cancelled = true; };
  }, [visible, uid]);

  const name = progress?.profile?.username?.trim() || 'Account';
  const level = levelFromXP(totalXP);
  const friendsLine = !friends || friends.added + friends.requests === 0
    ? "Add friends and see who's training"
    : [count(friends.added, 'friend'), friends.requests > 0 && count(friends.requests, 'request')].filter(Boolean).join(', ');
  const go = (route: '/friends' | '/terms' | '/privacy' | '/accessibility' | '/licences') => () => { onClose(); router.push(route); };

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
    resetCircle();
    setActiveLinkUp(null);
    await supabase.auth.signOut();
    // app/_layout.tsx's auth listener sends the user to /welcome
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
      resetCircle();
      setActiveLinkUp(null);
      onClose();
      // Sign out only once the sheet is gone; app/_layout.tsx then goes to /welcome
      await new Promise(resolve => setTimeout(resolve, CLOSE_MS + 40));
      await forgetAccountOnDevice();
    } catch (e) {
      Alert.alert("Couldn't delete your account", e instanceof Error ? e.message : 'Try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={name}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 2, paddingBottom: 14 }}>
        <PlayerAvatar id="me" name={name} size={64} me />
        <View style={{ flex: 1 }}>
          <Txt variant="bodyStrong" numberOfLines={1}>{handle ? `@${handle}` : session?.user?.email ?? 'Your account'}</Txt>
          <Txt variant="sub" tone="muted" style={{ marginTop: 2 }}>
            Level {level.level}, {(level.xpNeeded - level.xpIn).toLocaleString()} XP to level {level.level + 1}
          </Txt>
          <View style={{ maxWidth: 210, marginTop: 9 }}>
            <Bar height={7} value={level.progress} color={c.violet} label={`Progress to level ${level.level + 1}`} />
          </View>
        </View>
      </View>
      <Row chevron lead={<RowIcon name="people-outline" />} title="Friends" titleColor={c.violet} sub={friendsLine} onPress={go('/friends')} />
      <Row chevron minHeight={SHORT_ROW} title="Terms of Service" onPress={go('/terms')} />
      <Row chevron minHeight={SHORT_ROW} title="Privacy Policy" onPress={go('/privacy')} />
      <Row chevron minHeight={SHORT_ROW} title="Accessibility" onPress={go('/accessibility')} />
      <Row chevron minHeight={SHORT_ROW} title="Licences" onPress={go('/licences')} />
      <Row
        chevron
        title={exporting ? 'Preparing…' : 'Download my data'}
        sub="A copy of everything, as a file"
        disabled={exporting}
        onPress={() => { void downloadData(); }}
      />
      <Row chevron minHeight={SHORT_ROW} title="Sign out" haptic="light" onPress={() => { void signOut(); }} />
      <Row
        chevron
        title={deleting ? 'Deleting…' : 'Delete account'}
        titleColor={c.danger}
        sub="Removes your account and data for good"
        haptic="light"
        disabled={deleting}
        onPress={confirmDelete}
      />
    </Sheet>
  );
}
