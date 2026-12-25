/**
 * "Swap it" on Today: your saved workouts and the starter kits. Tap a workout to
 * put it on the card, or its play button to start it straight away.
 */

import { BodyThumb } from '@/components/BodyArt';
import { useWorkoutLauncher } from '@/components/log/useWorkoutLauncher';
import { ActionButton } from '@/components/train/ActionButton';
import { RoundPlay, Row, RowIcon, SectionTitle, Tag } from '@/components/ui/figures';
import { Sheet } from '@/components/ui/Sheet';
import { liftCount } from '@/components/WorkoutCard';
import type { Plan, Plans } from '@/lib/plans';
import { useTheme } from '@/theme';

export function WorkoutPickerSheet({ visible, onClose, plans, currentId, onPick }: {
  visible: boolean;
  onClose: () => void;
  plans: Plans;
  /** The workout on the card now. */
  currentId: string;
  onPick: (id: string) => void;
}) {
  const { c } = useTheme();
  const launcher = useWorkoutLauncher(onClose);
  const start = (p: Plan) => (p.source.kind === 'mine' ? launcher.startTemplate(p.source.template) : launcher.startKit(p.source.kit));

  const upNextFirst = [...plans.mine].sort((a, b) => Number(b.id === currentId) - Number(a.id === currentId));

  const row = (p: Plan, i: number) => (
    <Row
      key={p.id}
      first={i === 0}
      big
      lead={<BodyThumb look={p.look} />}
      title={p.name}
      sub={`${liftCount(p.lifts.length)}, ${p.minutes} min`}
      onPress={() => onPick(p.id)}
      accessibilityLabel={`${p.name}. ${liftCount(p.lifts.length)}, ${p.minutes} minutes`}
      accessibilityHint={p.id === currentId ? 'Already your next workout' : 'Makes it your next workout'}
      right={p.id === currentId ? <Tag>Up next</Tag> : <RoundPlay label={`Start ${p.name}`} onPress={() => start(p)} />}
    />
  );

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Swap it"
      footer={<ActionButton label="Start empty workout" icon="add" variant="secondary" onPress={launcher.startBlank} />}
    >
      {launcher.isActive && (
        <Row
          first chevron title="Resume workout" titleColor={c.accent} sub="Carry on with the one in progress"
          lead={<RowIcon name="barbell-outline" color={c.accent} />} onPress={launcher.resume}
        />
      )}
      {plans.mine.length > 0 && (
        <>
          <SectionTitle>Yours</SectionTitle>
          {upNextFirst.map(row)}
        </>
      )}
      <SectionTitle>Starter kits</SectionTitle>
      {plans.kits.map(row)}
    </Sheet>
  );
}
