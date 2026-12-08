/**
 * The summary slide's share card and its actions. The card is always drawn in
 * the dark palette so the shared PNG looks the same from every phone: black,
 * the Redy wordmark, the year and four headline numbers in mono. When an image
 * can't be shared, the same facts go out as text.
 */

import * as Sharing from 'expo-sharing';
import { useCallback, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Share, StyleSheet, Text, View, type TextProps } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { Button } from '@/components/ui';
import { LINKUP_NAME } from '@/constants/social';
import type { WrappedData } from '@/lib/wrapped';
import { palettes, radius, space, type } from '@/theme';
import { fmt, fmtBig, shareText } from './format';

type CardRef = RefObject<ComponentRef<typeof View> | null>;

/** Capture the card as a PNG and open the share sheet; text if that fails. */
export function useShareCard(d: WrappedData) {
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const [sharing, setSharing] = useState(false);

  const share = useCallback(async () => {
    setSharing(true);
    try {
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing unavailable');
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `My ${d.year} on Redy` });
    } catch {
      try { await Share.share({ message: shareText(d) }); } catch { /* sheet dismissed or unavailable */ }
    } finally {
      setSharing(false);
    }
  }, [d]);

  return { cardRef, share, sharing };
}

/** Fixed-palette text: the card must not follow the phone's light/dark setting. */
function CardText(props: TextProps) {
  return <Text maxFontSizeMultiplier={1.3} {...props} />;
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <View style={k.figure}>
      <CardText style={[type.numXl, k.text]} numberOfLines={1} adjustsFontSizeToFit>{value}</CardText>
      <CardText style={[type.caption, k.muted]}>{label}</CardText>
    </View>
  );
}

export function ShareCard({ d, cardRef }: { d: WrappedData; cardRef: CardRef }) {
  const rows: [string, string][] = [];
  if (d.favorite) rows.push(['Go-to lift', d.favorite.name]);
  if (d.mostProgress) rows.push(['Most progress', `${d.mostProgress.name} +${d.mostProgress.gainPct}%`]);
  if (d.topPartner) rows.push([`Top ${LINKUP_NAME} partner`, d.topPartner.name]);
  rows.push(['Level', `${d.level} · ${d.rank.title}`]);

  return (
    <View ref={cardRef} collapsable={false} style={k.card}>
      <View style={k.brandRow}>
        <CardText style={[type.title, k.text]}>Redy</CardText>
        <CardText style={[type.label, k.accent]}>Wrapped {d.year}</CardText>
      </View>
      <CardText style={[type.heading, k.text, k.archetype]}>{d.archetype.title}</CardText>
      <CardText style={[type.sub, k.muted]}>{d.archetype.blurb}</CardText>

      <View style={k.figures}>
        <View style={k.figureRow}>
          <Figure value={fmt(d.workouts)} label="workouts" />
          <Figure value={fmtBig(d.totalVolume)} label="lbs moved" />
        </View>
        <View style={k.figureRow}>
          <Figure value={fmt(d.prCount)} label="PRs" />
          <Figure value={`${d.weekStreak}`} label="week streak" />
        </View>
      </View>

      {rows.map(([label, value]) => (
        <View key={label} style={k.row}>
          <CardText style={[type.caption, k.muted]}>{label}</CardText>
          <CardText style={[type.subStrong, k.text, k.rowValue]} numberOfLines={1}>{value}</CardText>
        </View>
      ))}
    </View>
  );
}

/** Pinned under the summary slide, outside its tap zones. One primary: Share. */
export function ShareActions({
  onShare, sharing, onDone,
}: { onShare: () => void; sharing: boolean; onDone: () => void }) {
  return (
    <View style={k.actions}>
      <Button label="Done" variant="secondary" onPress={onDone} haptic="select" style={k.done} />
      <Button
        label="Share my year"
        icon="share-outline"
        onPress={onShare}
        loading={sharing}
        haptic="medium"
        style={k.share}
        accessibilityLabel={sharing ? 'Preparing your share card' : 'Share my year'}
      />
    </View>
  );
}

const dark = palettes.dark;

const k = StyleSheet.create({
  card: {
    backgroundColor: dark.bg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: dark.line,
    padding: space.xl,
  },
  brandRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md },
  text: { color: dark.text },
  muted: { color: dark.textMuted },
  accent: { color: dark.accentFg },
  archetype: { marginTop: space.lg },

  figures: { marginTop: space.lg, marginBottom: space.sm, gap: space.md },
  figureRow: { flexDirection: 'row', gap: space.md },
  figure: { flex: 1 },

  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md,
    paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: dark.line,
  },
  rowValue: { flexShrink: 1, textAlign: 'right' },

  actions: { flexDirection: 'row', gap: space.sm, paddingTop: space.md },
  done: { flex: 1 },
  share: { flex: 2 },
});
