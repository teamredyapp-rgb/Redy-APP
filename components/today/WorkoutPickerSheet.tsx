/**
 * "Choose a workout" sheet on Today: start the suggested kit, one of your saved
 * workouts, another free kit, or an empty session.
 */

import { useEffect, useState } from 'react';

import { useWorkoutLauncher } from '@/components/log/useWorkoutLauncher';
import { ListRow, SectionLabel } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { useAuth } from '@/lib/authContext';
import { fetchWorkoutTemplates, type WorkoutTemplateWithExercises } from '@/lib/database';
import { QUICK_START_TEMPLATES, type QuickStartTemplate } from '@/lib/quickStartTemplates';
import { space } from '@/theme';

export function WorkoutPickerSheet({
  visible, onClose, suggested,
}: { visible: boolean; onClose: () => void; suggested: QuickStartTemplate }) {
  const { userId } = useAuth();
  const launcher = useWorkoutLauncher(onClose);
  const [templates, setTemplates] = useState<WorkoutTemplateWithExercises[]>([]);

  useEffect(() => {
    if (!visible || !userId) return;
    let cancelled = false;
    fetchWorkoutTemplates(userId)
      .then(t => { if (!cancelled) setTemplates(t); })
      .catch(() => { /* saved workouts are optional here; kits still show */ });
    return () => { cancelled = true; };
  }, [visible, userId]);

  const otherKits = QUICK_START_TEMPLATES.filter(k => k.id !== suggested.id);
  const kitMeta = (k: QuickStartTemplate) => `${k.exercises.length} exercises · ${k.duration.replace('~', '')}`;

  return (
    <Sheet visible={visible} onClose={onClose} title="Choose a workout">
      <SectionLabel>Suggested</SectionLabel>
      {launcher.isActive && (
        <ListRow icon="barbell-outline" title="Resume workout" sub="Continue your session in progress" onPress={launcher.resume} />
      )}
      <ListRow
        title={suggested.name}
        sub={kitMeta(suggested)}
        trailing="play-circle-outline"
        divider={false}
        accessibilityLabel={`Start ${suggested.name}`}
        onPress={() => launcher.startKit(suggested)}
      />

      {templates.length > 0 && (
        <>
          <SectionLabel style={{ marginTop: space.xl }}>Your workouts</SectionLabel>
          {templates.map((tpl, i) => (
            <ListRow
              key={tpl.id}
              title={tpl.name}
              sub={`${tpl.exercises.length} exercises`}
              trailing="play-circle-outline"
              divider={i < templates.length - 1}
              accessibilityLabel={`Start ${tpl.name}`}
              onPress={() => launcher.startTemplate(tpl)}
            />
          ))}
        </>
      )}

      <SectionLabel style={{ marginTop: space.xl }}>Free kits</SectionLabel>
      {otherKits.map(kit => (
        <ListRow
          key={kit.id}
          title={kit.name}
          sub={kitMeta(kit)}
          trailing="play-circle-outline"
          accessibilityLabel={`Start ${kit.name}`}
          onPress={() => launcher.startKit(kit)}
        />
      ))}
      <ListRow
        icon="add-circle-outline"
        title="Start empty workout"
        sub="Blank session, add exercises as you go"
        divider={false}
        onPress={launcher.startBlank}
      />
    </Sheet>
  );
}
