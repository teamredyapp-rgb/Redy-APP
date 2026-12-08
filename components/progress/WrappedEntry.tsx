/**
 * Door into Redy Wrapped from Progress. Prominent in December and January
 * (in season); a single row the rest of the year. Opens /wrapped for the year.
 */

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { View } from 'react-native';

import { ListRow, Panel, PressableScale, Txt } from '@/components/ui';
import { GlassFill } from '@/components/ui/Glass';
import { wrappedSeason } from '@/lib/wrapped';
import { makeStyles, radius, space, useTheme } from '@/theme';

export function WrappedEntry() {
  const { c } = useTheme();
  const s = useStyles();
  const { year, inSeason } = wrappedSeason();
  const open = () => router.push({ pathname: '/wrapped', params: { year: String(year) } });

  if (!inSeason) {
    return (
      <Panel style={s.rowPanel}>
        <ListRow
          icon="play-circle-outline"
          title={`Your ${year} so far`}
          sub="A preview of your Redy Wrapped"
          onPress={open}
          haptic="light"
          divider={false}
        />
      </Panel>
    );
  }

  return (
    <PressableScale
      onPress={open}
      haptic="light"
      accessibilityLabel={`Watch your ${year} Redy Wrapped`}
      style={s.card}
    >
      <GlassFill radius={radius.lg} />
      <Txt variant="label" tone="accent">Redy Wrapped</Txt>
      <Txt variant="title" style={s.title}>Your {year} is here</Txt>
      <Txt variant="sub" tone="muted">Favorite lift, biggest progress, every PR and who you trained with.</Txt>
      <View style={s.cta}>
        <Ionicons name="play" size={18} color={c.onAccent} />
        <Txt variant="bodyStrong" tone="onAccent">Watch</Txt>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  rowPanel: { paddingVertical: space.xs },
  card: { borderRadius: radius.lg, padding: space.xl, gap: space.xs },
  title: { marginTop: space.xs },
  cta: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.sm,
    marginTop: space.md, height: 44, paddingHorizontal: space.xl, borderRadius: radius.pill,
    backgroundColor: c.accent, borderWidth: 1, borderColor: c.accentBorder,
  },
}));
