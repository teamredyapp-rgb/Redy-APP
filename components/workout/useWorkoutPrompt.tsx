import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, View, type AlertButton } from 'react-native';

import { Button, Txt } from '@/components/ui';
import { Sheet } from '@/components/ui/Sheet';
import { space } from '@/theme';

type Choice = AlertButton & { text: string };
type Prompt = { title: string; message: string; choices: Choice[] };

/** React Native Web's Alert does nothing. Use the same choices in a Redy sheet on web. */
export function useWorkoutPrompt() {
  const [current, setCurrent] = useState<Prompt | null>(null);
  const close = useCallback(() => setCurrent(null), []);
  const ask = useCallback((title: string, message: string, choices: Choice[]) => {
    if (Platform.OS === 'web') setCurrent({ title, message, choices });
    else Alert.alert(title, message, choices);
  }, []);

  // Browser Back can leave the originating screen while a choice is open.
  useEffect(() => {
    if (!current) return;
    window.addEventListener('popstate', close);
    return () => window.removeEventListener('popstate', close);
  }, [current, close]);

  const prompt = current && (
    <Sheet visible title={current.title} titleLines={2} onClose={close}>
      <View style={{ gap: space.md }}>
        <Txt tone="muted">{current.message}</Txt>
        {current.choices.map(choice => (
          <Button
            key={choice.text}
            label={choice.text}
            variant={choice.style === 'destructive' ? 'danger' : choice.style === 'cancel' ? 'secondary' : 'primary'}
            onPress={() => { close(); choice.onPress?.(); }}
          />
        ))}
      </View>
    </Sheet>
  );
  return { ask, prompt };
}
