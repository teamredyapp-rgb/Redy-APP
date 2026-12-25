/**
 * The way into Redy Wrapped from Progress: a violet card in December and January,
 * one quiet row the rest of the year.
 */

import { router } from 'expo-router';
import { View } from 'react-native';

import { Icon, PressableScale, Txt } from '@/components/ui';
import { BigName, Row, RowIcon } from '@/components/ui/figures';
import { wrappedSeason } from '@/lib/wrapped';
import { makeStyles, useTheme } from '@/theme';

const PLAY = 60;

export function WrappedEntry() {
  const { c } = useTheme();
  const s = useStyles();
  const { year, inSeason } = wrappedSeason();
  const open = () => router.push({ pathname: '/wrapped', params: { year: String(year) } });

  if (!inSeason) {
    return (
      <Row
        lead={<RowIcon name="play-circle-outline" color={c.violet} />}
        title={`Your ${year} so far`}
        sub="A first look at your Redy Wrapped"
        chevron
        haptic="light"
        onPress={open}
      />
    );
  }

  return (
    <PressableScale onPress={open} haptic="light" accessibilityLabel={`Your ${year} is here`} accessibilityHint="Plays your Redy Wrapped" style={s.card}>
      <View style={{ flex: 1 }}>
        <BigName size={52} line={0.84} color={c.onAccent} end="is here">{`Your ${year}`}</BigName>
        <Txt style={s.text}>Every record, and who you trained with.</Txt>
      </View>
      <View style={s.play}><Icon name="play" size={24} color={c.accent} /></View>
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  card: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 12, padding: 18, borderRadius: 26, backgroundColor: c.violet,
    backgroundImage: 'linear-gradient(118deg, rgba(255,255,255,0.30) 0%, rgba(255,255,255,0.08) 34%, rgba(255,255,255,0) 34.4%)',
    boxShadow: 'inset 0px 2px 0px rgba(255,255,255,0.5), inset 0px -3px 0px rgba(0,0,0,0.16)',
  },
  text: { fontSize: 16, lineHeight: 22, marginTop: 10, maxWidth: 210, color: '#1D1240' },
  play: { width: PLAY, height: PLAY, borderRadius: PLAY / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: c.onAccent },
}));
