/**
 * The lift you are on: the body with every muscle it works, its name, and the sets
 * you have done so far. It takes whatever height is left over the set in front of you.
 */

import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BodyArt } from '@/components/BodyArt';
import { plural, shortVolume } from '@/components/train/format';
import { Icon, PressableScale, Txt } from '@/components/ui';
import { BigName, ColourKey, SetFigure, Tag, Unit, Big } from '@/components/ui/figures';
import { CARD_EDGE, CARD_FILL, CARD_GLOSS, CUT_AT_TOP, nameSize } from '@/components/WorkoutCard';
import type { Best, SetRecord } from '@/lib/liftHistory';
import { recordSize } from '@/lib/liftHistory';
import { gradedLook } from '@/lib/muscles';
import type { WorkSet, WorkoutExercise } from '@/lib/workoutContext';
import { layout, makeStyles, minHit, useTheme } from '@/theme';
import { SET_TYPES, setNumbers, volumeOf } from './format';
import { listEnter, listExit, listLayout } from './layout';

const PAD = 16;
const RADIUS = 26;
/** The lift's name sits this far down its picture. */
const NAME_AT = 0.7;

function DoneRow({ ex, set, number, record, onPress }: {
  ex: WorkoutExercise; set: WorkSet; number: number; record?: SetRecord; onPress: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const { weight, reps } = setNumbers(ex, set);
  const type = SET_TYPES[set.type];
  const color = set.type === 'WS' ? c.accent : type.color(c);
  return (
    <Animated.View entering={listEnter} exiting={listExit} layout={listLayout}>
      <PressableScale
        onPress={onPress}
        haptic="select"
        accessibilityLabel={`Set ${number} done, ${weight} pounds for ${reps} reps${record ? `, a record by ${recordSize(record)}` : ''}${set.type === 'WS' ? '' : `, ${type.label}`}`}
        accessibilityHint="Change or delete this set"
        style={s.done}
      >
        <Txt variant="subStrong" tone="muted" style={s.number}>{number}</Txt>
        <View style={{ flex: 1 }}>
          {parseFloat(weight) > 0 || weight.includes('/')
            ? <SetFigure weight={weight} reps={reps} />
            : <Big size={26} numberOfLines={1}>{reps}<Unit color={c.textSoft}>{reps === '1' ? 'rep' : 'reps'}</Unit></Big>}
        </View>
        {record
          ? <Tag>{`Record +${recordSize(record)}`}</Tag>
          : (
            <View style={s.ok}>
              <Icon name="checkmark" size={18} color={color} />
              <Txt variant="numSm" style={{ color }}>{set.type === 'WS' ? 'Done' : type.label}</Txt>
            </View>
          )}
      </PressableScale>
    </Animated.View>
  );
}

export function LiftStage({ ex, best, records, short, onOptions, onSet }: {
  ex: WorkoutExercise;
  /** Your best before this workout. */
  best: Best | null;
  records: ReadonlyMap<string, SetRecord>;
  /** During a Link Up your partner's card needs the room, so the sets you did are folded away. */
  short?: boolean;
  onOptions: () => void;
  onSet: (set: WorkSet) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const width = useWindowDimensions().width - layout.dockPad * 2;
  const [open, setOpen] = useState(false);
  /** Where the words start, which is where the picture has to end. */
  const [wordsAt, setWordsAt] = useState<number | null>(null);
  const look = gradedLook(ex);
  const done = ex.sets.filter(x => x.done);
  const fresh = done.length === 0 && !short;
  const listed = !fresh && (!short || open);
  const moved = volumeOf([ex]);

  // A body that is cut off at the top has to reach the top of the card, so there it grows instead of moving down
  const cut = CUT_AT_TOP.includes(look.view);
  const size = cut && wordsAt !== null ? Math.max(width, wordsAt / NAME_AT) : width;
  const top = (wordsAt ?? 0) - size * NAME_AT;

  const line = short ? `${done.length} of ${plural(ex.sets.length, 'set')} done` : fresh
    ? [
      `${plural(ex.sets.length, 'set')}.`,
      best && (best.weight > 0 ? `Your best is ${best.weight} lb for ${plural(best.reps, 'rep')}.` : `Your best is ${plural(best.reps, 'rep')}.`),
      !best && 'New for you.',
    ].filter(Boolean).join(' ')
    : moved > 0 ? `${shortVolume(moved)} lb moved so far` : `${done.length} of ${plural(ex.sets.length, 'set')} done`;

  return (
    <View style={[s.stage, fresh ? { borderRadius: RADIUS, paddingBottom: 26 } : { borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS }, short && s.short]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.art, fresh ? { borderRadius: RADIUS } : { borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS }]}>
        {wordsAt !== null && (
          <>
            <BodyArt look={look} style={{ position: 'absolute', width: size, left: (width - size) / 2, top }} />
            <View style={[s.fade, { top: wordsAt - (fresh ? 52 : 34), height: fresh ? 170 : 122 }]} />
            <View style={[s.fill, { top: wordsAt + (fresh ? 117 : 87) }]} />
          </>
        )}
        <View style={[StyleSheet.absoluteFill, s.gloss, fresh ? { borderRadius: RADIUS } : { borderTopLeftRadius: RADIUS, borderTopRightRadius: RADIUS }]} />
      </View>

      <View onLayout={e => setWordsAt(e.nativeEvent.layout.y)}>
        <PressableScale onPress={onOptions} haptic="select" accessibilityLabel={`${ex.name}. ${line}`} accessibilityHint="Options for this lift">
          <BigName size={nameSize(ex.name, fresh ? 60 : 46, width - PAD * 2)}>{ex.name}</BigName>
          {!short && <Txt variant="sub" tone="soft" style={fresh ? s.lineBig : s.line}>{line}</Txt>}
        </PressableScale>
        {short && (
          <PressableScale
            onPress={() => setOpen(o => !o)}
            haptic="select"
            disabled={done.length === 0}
            accessibilityLabel={line}
            accessibilityHint={open ? 'Hides the sets you did' : 'Shows the sets you did'}
            style={s.fold}
          >
            <Txt variant="sub" tone="soft">{line}</Txt>
            {done.length > 0 && <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.textSoft} />}
          </PressableScale>
        )}
        {fresh && <View style={{ marginTop: 12 }}><ColourKey items={look.key} /></View>}
        {listed && (
          <View style={{ marginTop: short ? 0 : 8 }}>
            {ex.sets.map((set, i) => set.done && (
              <DoneRow key={set.id} ex={ex} set={set} number={i + 1} record={records.get(set.id)} onPress={() => onSet(set)} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  stage: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: 104, paddingHorizontal: PAD, paddingBottom: 6 },
  art: { overflow: 'hidden', backgroundColor: '#000000' },
  fade: { position: 'absolute', left: 0, right: 0, backgroundImage: `linear-gradient(180deg, rgba(11,11,13,0) 0%, rgba(11,11,13,0.76) 58%, ${CARD_FILL} 100%)` },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: CARD_FILL },
  gloss: { backgroundImage: CARD_GLOSS, boxShadow: CARD_EDGE },
  /** The picture shows less of the body, and it lies over the card above it. */
  short: { paddingTop: 78 },
  fold: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: minHit, marginTop: -8, marginBottom: -8, paddingRight: 12 },
  line: { marginTop: 4 },
  lineBig: { fontSize: 16, lineHeight: 21, marginTop: 4 },

  done: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 4, borderTopWidth: 1, borderTopColor: c.meterOff },
  number: { width: 22 },
  ok: { flexDirection: 'row', alignItems: 'center', gap: 4 },
}));
