/**
 * Picking a day: the strip of recent days under the header, and the sheet with
 * a year of days by month (used for history and for copying a meal).
 */

import { useState } from 'react';
import { ActivityIndicator, Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button, PressableScale, SectionLabel, Txt, type Tone } from '@/components/ui';
import { GlassFill } from '@/components/ui/Glass';
import { Sheet } from '@/components/ui/Sheet';
import { layout, makeStyles, minHit, radius, space, useTheme } from '@/theme';
import { addDays, dateKey, dayLabel, longDate, sameDay } from './types';

const STRIP_GAP = space.xs;
const HISTORY_DAYS = 365;
const MONTHS_FIRST = 2;
const MONTHS_MORE = 3;

function weekdayShort(d: Date, today: Date): string {
  return sameDay(d, today) ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' });
}

function a11yDay(d: Date, today: Date): string {
  const rel = dayLabel(d, today);
  return rel === 'Today' || rel === 'Yesterday' ? `${rel}, ${longDate(d)}` : longDate(d);
}

// ─── Strip ─────────────────────────────────────────────────────────────────────

/** The last few days ending today; as many as fit at full touch size (5 to 7). */
export function DayStrip({ today, selected, onSelect }: {
  today: Date; selected: Date; onSelect: (d: Date) => void;
}) {
  const s = useStyles();
  const { width } = useWindowDimensions();
  const fit = Math.floor((width - layout.screenPad * 2 + STRIP_GAP) / (minHit + STRIP_GAP));
  const count = Math.max(5, Math.min(7, fit));
  const days = Array.from({ length: count }, (_, i) => addDays(today, i - (count - 1)));

  return (
    <View style={s.strip}>
      {days.map(d => {
        const on = sameDay(d, selected);
        return (
          <PressableScale
            key={dateKey(d)}
            onPress={() => { if (!on) onSelect(d); }}
            haptic={on ? undefined : 'select'}
            accessibilityState={{ selected: on }}
            accessibilityLabel={a11yDay(d, today)}
            style={[s.stripDay, on && s.stripDayOn]}
          >
            {!on && <GlassFill radius={radius.md} />}
            <Txt variant="caption" tone={on ? 'onAccent' : 'muted'} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {weekdayShort(d, today)}
            </Txt>
            <Txt variant={on ? 'num' : 'numSm'} tone={on ? 'onAccent' : 'text'} maxFontSizeMultiplier={1.2}>
              {d.getDate()}
            </Txt>
          </PressableScale>
        );
      })}
    </View>
  );
}

// ─── A year of days, by month ──────────────────────────────────────────────────

interface Month { key: string; label: string; days: Date[] }

function monthsBack(today: Date): Month[] {
  const months: Month[] = [];
  for (let i = 0; i < HISTORY_DAYS; i++) {
    const d = addDays(today, -i);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (months[months.length - 1]?.key !== key) {
      months.push({ key, label: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), days: [] });
    }
    months[months.length - 1].days.push(d);
  }
  return months;
}

export interface PickerNotice { tone: Tone; text: string }

/**
 * Sheet with the past year of days, newest first, grouped by month. Shows two
 * months at first and more on request, so it opens quickly.
 */
export function DayPickerSheet({
  visible, onClose, title, intro, today, current, disabled, busy, notice, onPick,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  intro?: string;
  today: Date;
  /** Marked as the day on screen. */
  current?: Date;
  /** Shown but not pickable (for example the day you are copying into). */
  disabled?: Date;
  /** A day being loaded after it was picked. */
  busy?: Date | null;
  notice?: PickerNotice | null;
  onPick: (d: Date) => void;
}) {
  const s = useStyles();
  const { c } = useTheme();
  const [shown, setShown] = useState(MONTHS_FIRST);
  const months = monthsBack(today);
  const visibleMonths = months.slice(0, shown);

  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {!!intro && <Txt variant="sub" tone="muted" style={s.intro}>{intro}</Txt>}
      {!!notice && (
        <Animated.View entering={FadeIn} style={s.notice} accessibilityLiveRegion="polite">
          <Txt variant="sub" tone={notice.tone}>{notice.text}</Txt>
        </Animated.View>
      )}
      {visibleMonths.map(m => (
        <View key={m.key} style={s.month}>
          <SectionLabel style={s.monthLabel}>{m.label}</SectionLabel>
          <View style={s.grid}>
            {m.days.map(d => {
              const isCurrent = !!current && sameDay(d, current);
              const isOff = !!disabled && sameDay(d, disabled);
              const isBusy = !!busy && sameDay(d, busy);
              const isToday = sameDay(d, today);
              return (
                <Pressable
                  key={dateKey(d)}
                  onPress={() => onPick(d)}
                  disabled={isOff || !!busy}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isCurrent, disabled: isOff, busy: isBusy }}
                  accessibilityLabel={a11yDay(d, today)}
                  style={({ pressed }) => [
                    s.cell,
                    isCurrent && s.cellOn,
                    isOff && s.cellOff,
                    pressed && s.cellPressed,
                  ]}
                >
                  {isBusy ? (
                    <ActivityIndicator size="small" color={isCurrent ? c.onAccent : c.accentFg} />
                  ) : (
                    <>
                      <Txt
                        variant="caption"
                        tone={isCurrent ? 'onAccent' : isToday ? 'accent' : 'muted'}
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.2}
                      >
                        {weekdayShort(d, today)}
                      </Txt>
                      <Txt variant="numSm" tone={isCurrent ? 'onAccent' : 'text'} maxFontSizeMultiplier={1.2}>
                        {d.getDate()}
                      </Txt>
                    </>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      {shown < months.length && (
        <Button
          label="Show earlier months"
          variant="outline"
          size="md"
          haptic="select"
          onPress={() => setShown(n => n + MONTHS_MORE)}
          style={s.more}
        />
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  strip: { flexDirection: 'row', gap: STRIP_GAP },
  stripDay: {
    flex: 1, minWidth: minHit, height: 58, borderRadius: radius.md,
    alignItems: 'center', justifyContent: 'center', gap: 1,
    borderWidth: 1, borderColor: 'transparent',
  },
  stripDayOn: { backgroundColor: c.accent, borderColor: c.accentBorder },

  intro: { marginBottom: space.md },
  notice: {
    padding: space.md, marginBottom: space.md, borderRadius: radius.md,
    backgroundColor: c.panelHi,
  },
  month: { marginBottom: space.lg },
  monthLabel: { marginBottom: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: {
    width: minHit + 4, height: 56, borderRadius: radius.sm,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi, borderWidth: 1, borderColor: c.panelHi,
  },
  cellOn: { backgroundColor: c.accent, borderColor: c.accentBorder },
  cellOff: { opacity: 0.4 },
  cellPressed: { opacity: 0.6, transform: [{ scale: 0.97 }] },
  more: { alignSelf: 'center', marginTop: space.xs },
}));
