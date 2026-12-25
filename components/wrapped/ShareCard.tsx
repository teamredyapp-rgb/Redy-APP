/**
 * The last slide: a card to share, and its buttons. The card is drawn in fixed colours,
 * so the shared picture looks the same from every phone. When a picture can't be
 * shared, the same facts go out as text.
 */

import * as Sharing from 'expo-sharing';
import { useCallback, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { BodyArt } from '@/components/BodyArt';
import { Button, Txt } from '@/components/ui';
import { Big, BigName } from '@/components/ui/figures';
import { CARD_EDGE, CARD_GLOSS } from '@/components/WorkoutCard';
import { fitLine, fitName } from '@/lib/bigNumber';
import { yearColours } from '@/lib/muscles';
import type { WrappedData } from '@/lib/wrapped';
import { palettes } from '@/theme';
import { fmt, fmtBig, plural, shareText } from './format';
import { useStage } from './stage';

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

const c = palettes.dark;
/** Space beside the card, and between its edge and its words. */
const BESIDE = 34;
const PAD = 20;
/** Below the bars and the top row. */
const HEADER = 78;
const BODY_WIDTH = 312;

export function ShareCard({ d, name, cardRef }: { d: WrappedData; name: string; cardRef: CardRef }) {
  const { k, width, insets } = useStage();
  const inside = width - (BESIDE + PAD) * 2;
  const look = useMemo(() => ({ view: 'whole' as const, colours: yearColours(d.lifts) }), [d.lifts]);
  const moved = `${fmtBig(d.totalVolume)} lb`;
  // "Alex", "moved" and the weight, a line each
  const size = Math.min(fitName(name || 'I', inside, 62 * k, 1), fitLine(moved, inside, 62 * k));
  const line = { size, line: 0.86, color: c.text, maxFontSizeMultiplier: 1 };
  const figures = [
    { value: d.workouts, label: plural(d.workouts, 'workout', 'workouts'), color: c.violet },
    { value: d.prCount, label: plural(d.prCount, 'record', 'records'), color: c.danger },
    { value: d.weekStreak, label: 'week streak', color: c.orange },
  ];
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, paddingTop: insets.top + HEADER, paddingHorizontal: BESIDE }]}>
      <View ref={cardRef} collapsable={false} style={styles.card}>
        <BodyArt look={look} style={{ position: 'absolute', top: 18 * k, left: '50%', marginLeft: (-BODY_WIDTH / 2) * k, width: BODY_WIDTH * k }} />
        <View style={[StyleSheet.absoluteFill, styles.fade]} />
        <View style={[StyleSheet.absoluteFill, styles.gloss]} />
        <View style={styles.brand}>
          <Big size={32} black color={c.text} maxFontSizeMultiplier={1}>Redy</Big>
          <Big size={32} black color={c.text} maxFontSizeMultiplier={1}>{d.year}</Big>
        </View>
        <View>
          {name ? <BigName {...line} end="moved">{name}</BigName> : <BigName {...line}>I moved</BigName>}
          <BigName {...line} color={c.accent}>{moved}</BigName>
          <View style={styles.figures}>
            {figures.map(f => (
              <View key={f.label} style={{ flexGrow: 1 }}>
                <Big size={44} black color={f.color} maxFontSizeMultiplier={1} numberOfLines={1}>{fmt(f.value)}</Big>
                <Txt variant="numSm" maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: c.textSoft }}>{f.label}</Txt>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

/** Pinned under the card, outside its tap zones. */
export function ShareActions({ onShare, sharing, onDone }: { onShare: () => void; sharing: boolean; onDone: () => void }) {
  return (
    <>
      <Button
        label="Share my year"
        icon="share-outline"
        onPress={onShare}
        loading={sharing}
        haptic="medium"
        accessibilityLabel={sharing ? 'Preparing your share card' : 'Share my year'}
      />
      <Button label="Done" variant="outline" onPress={onDone} haptic="select" />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1, justifyContent: 'space-between', overflow: 'hidden', borderRadius: 30, paddingHorizontal: PAD, paddingTop: 18, paddingBottom: PAD,
    backgroundColor: '#0B0B0D', backgroundImage: 'linear-gradient(180deg, #2A1F5C 0%, #15102B 46%, #0B0B0D 72%)',
  },
  fade: { backgroundImage: 'linear-gradient(180deg, rgba(11,11,13,0) 46%, rgba(11,11,13,0.86) 60%, #0B0B0D 70%)' },
  gloss: { borderRadius: 30, backgroundImage: CARD_GLOSS, boxShadow: CARD_EDGE },
  brand: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  figures: { flexDirection: 'row', gap: 10, marginTop: 16 },
});
