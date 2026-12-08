import { router } from 'expo-router';

import { IconButton } from '@/components/ui';

interface Props {
  /** Read by screen readers; the button itself is the back arrow. */
  label?: string;
  onPress?: () => void;
}

/** Back arrow with a full-size touch target. Goes back unless `onPress` says otherwise. */
export function BackButton({ label = 'Go back', onPress }: Props) {
  return <IconButton icon="chevron-back" label={label} onPress={onPress ?? (() => router.back())} />;
}
