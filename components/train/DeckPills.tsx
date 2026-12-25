/** One pill per workout of yours, and one for the starter kits: tap to bring that card to the front. */

import { useEffect, useRef, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';

import { PressableScale, Txt } from '@/components/ui';
import { pillName, type Plan } from '@/lib/plans';
import { layout, makeStyles, minHit } from '@/theme';

const GAP = 6;

export function DeckPills({ cards, activeId, onPick }: { cards: readonly Plan[]; activeId: string | null; onPick: (id: string) => void }) {
  const s = useStyles();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const places = useRef(new Map<string, number>());

  const mine = cards.filter(p => p.source.kind === 'mine');
  const kits = cards.filter(p => p.source.kind === 'kit');
  const kitInFront = kits.some(p => p.id === activeId);
  // Until you have a workout of your own, every kit gets its own pill
  const pills = mine.length > 0
    ? [
        ...mine.map(p => ({ id: p.id, label: pillName(p.name), full: p.name, on: p.id === activeId, dashed: false })),
        ...(kits.length > 0 ? [{ id: kits[0].id, label: `${kits.length} kits`, full: `${kits.length} starter kits`, on: kitInFront, dashed: true }] : []),
      ]
    : kits.map(p => ({ id: p.id, label: p.name, full: p.name, on: p.id === activeId, dashed: false }));
  const current = pills.find(p => p.on)?.id;

  // More pills than fit: keep the picked one in view
  useEffect(() => {
    const x = current === undefined ? undefined : places.current.get(current);
    if (x !== undefined) scroll.current?.scrollTo({ x: Math.max(0, x - 80), animated: true });
  }, [current]);

  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.rail}
      contentContainerStyle={s.content}
      accessibilityRole="tablist"
      accessibilityLabel="Workouts"
    >
      {pills.map(p => (
        <View key={p.id} onLayout={e => { places.current.set(p.id, e.nativeEvent.layout.x); }}>
          <PressableScale
            onPress={() => { if (!p.on) onPick(p.id); }}
            haptic="select"
            accessibilityRole="tab"
            accessibilityState={{ selected: p.on }}
            accessibilityLabel={p.full}
            style={[s.pill, p.dashed && !p.on && s.dashed, p.on && s.on]}
          >
            <Txt variant="subStrong" tone={p.on ? 'onAccent' : p.dashed ? 'muted' : 'soft'} maxFontSizeMultiplier={1.4} numberOfLines={1}>{p.label}</Txt>
          </PressableScale>
        </View>
      ))}
    </ScrollView>
  );
}

const useStyles = makeStyles(c => ({
  rail: { flexGrow: 0, flexShrink: 0 },
  content: { gap: GAP, paddingHorizontal: layout.screenPad, paddingBottom: 12, minHeight: minHit + 12 },
  pill: {
    minHeight: minHit, paddingHorizontal: 13, borderRadius: minHit / 2, borderWidth: 1.5, borderColor: c.panelHiBorder,
    alignItems: 'center', justifyContent: 'center', maxWidth: 220,
  },
  dashed: { borderStyle: 'dashed' },
  on: { backgroundColor: c.selected, borderColor: c.selected },
}));
