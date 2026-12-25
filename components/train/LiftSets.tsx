/** One lift of a finished workout, with every set you did. */

import { Text, View } from 'react-native';

import { BodyThumb } from '@/components/BodyArt';
import { Txt } from '@/components/ui';
import { Big, Tag, Unit } from '@/components/ui/figures';
import type { LogExerciseDetail } from '@/lib/database';
import { liftLook } from '@/lib/muscles';
import { bigType, font, makeStyles, useTheme } from '@/theme';

type LoggedSet = LogExerciseDetail['sets'][number];
interface SetGroup { weight: string; reps: string[]; warmUp: boolean; record: boolean; sides: boolean }

/** Sets done one after the other with the same weight share a line: "75 lb for 9 10 7 reps". */
function groupSets(sets: readonly LoggedSet[]): SetGroup[] {
  const groups: SetGroup[] = [];
  for (const set of sets) {
    const sides = !!(set.r_weight || set.r_reps);
    const weight = sides && set.r_weight !== set.weight ? `${set.weight || 0}/${set.r_weight || 0}` : String(set.weight || 0);
    const reps = sides ? `${set.reps || 0}/${set.r_reps || 0}` : String(set.reps || 0);
    const warmUp = set.type === 'W';
    const last = groups[groups.length - 1];
    if (last && last.weight === weight && last.warmUp === warmUp && last.sides === sides) {
      last.reps.push(reps);
      last.record ||= !!set.is_pr;
    } else {
      groups.push({ weight, reps: [reps], warmUp, record: !!set.is_pr, sides });
    }
  }
  return groups;
}

function SetLine({ group: g }: { group: SetGroup }) {
  const { c } = useTheme();
  const s = useStyles();
  const bodyweight = !(parseFloat(g.weight) > 0);
  const after = g.sides ? 'reps, left/right' : g.reps.length === 1 && g.reps[0] === '1' ? 'rep' : 'reps';
  return (
    <View
      accessible
      accessibilityLabel={`${g.warmUp ? 'Warm-up, ' : ''}${bodyweight ? 'bodyweight' : `${g.weight} pounds`} for ${g.reps.join(', ')} ${after}${g.record ? ', a record' : ''}`}
      style={s.setLine}
    >
      {bodyweight
        ? <Text maxFontSizeMultiplier={1.3} style={s.words}>Bodyweight</Text>
        : <Big size={26} color={g.record ? c.accent : g.warmUp ? c.textMuted : undefined}>{g.weight}<Unit color={c.textSoft}>lb</Unit></Big>}
      <Text maxFontSizeMultiplier={1.3} style={s.words}>
        for{' '}
        <Text style={[s.reps, g.warmUp && { color: c.textMuted }]}>{` ${g.reps.join(' ')} `}</Text>
        {' '}{after}{g.warmUp ? ', warm-up' : ''}
      </Text>
    </View>
  );
}

export function LiftSets({ lift: ex }: { lift: LogExerciseDetail }) {
  const s = useStyles();
  return (
    <View style={s.lift}>
      <BodyThumb look={liftLook(ex)} />
      <View style={{ flex: 1 }}>
        <View style={s.liftHead}>
          <Txt variant="heading" numberOfLines={2} style={{ flexShrink: 1 }}>{ex.name}</Txt>
          {ex.sets.some(x => x.is_pr) && <Tag size="sm">Record</Tag>}
        </View>
        {groupSets(ex.sets).map((g, k) => <SetLine key={k} group={g} />)}
      </View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  lift: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 11, paddingBottom: 10 },
  liftHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  setLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 16, marginTop: 3 },
  words: { fontFamily: font.semibold, fontSize: 15, lineHeight: 24, color: c.textSoft },
  reps: { ...bigType(22), marginVertical: 0, color: c.text },
}));
