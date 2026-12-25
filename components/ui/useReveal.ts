/**
 * Keeps the field being typed in where it can be seen. Give the result to the
 * scroll view around a form: it scrolls when the keyboard makes it shorter, or
 * when the next field is picked. A browser does this by itself.
 */

import { useRef, type ComponentRef } from 'react';
import { Platform, TextInput, type ScrollView } from 'react-native';

/** Space left under the field. */
const ROOM = 16;

/** `scrolledTo` says how far the view is scrolled now. */
export function useReveal(scrolledTo: () => number) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);

  const reveal = () => {
    if (Platform.OS === 'web') return;
    // After the layout the keyboard asked for
    requestAnimationFrame(() => {
      const view = ref.current;
      const field = TextInput.State.currentlyFocusedInput();
      if (!view || !field) return;
      view.getNativeScrollRef()?.measureInWindow((_x, top, _w, height) => {
        field.measureInWindow((_fx, fieldTop, _fw, fieldHeight) => {
          const hidden = fieldTop + fieldHeight + ROOM - (top + height);
          if (hidden > 0) view.scrollTo({ y: scrolledTo() + hidden, animated: true });
        });
      });
    });
  };

  return { ref, onFocus: reveal, onLayout: reveal };
}
