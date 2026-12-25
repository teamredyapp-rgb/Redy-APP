/**
 * Picking a day: the week under the header, and the sheet with a year of days by month
 * (used for history and for copying a meal). The line under a day says how close it came
 * to its calorie target.
 */

import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button, PressableScale, Txt, type Tone } from '@/components/ui';
import { Big, SectionTitle, statusColor } from '@/components/ui/figures';
import { Sheet } from '@/components/ui/Sheet';
import { makeStyles, radius, space, useTheme, type Palette } from '@/theme';
import { addDays, dateKey, dayLabel, longDate, sameDay } from './types';

export const STRIP_DAYS = 7;
const HISTORY_DAYS = 365;
const MONTHS_FIRST = 2;
const MONTHS_MORE = 3;
/** This far past the target still counts as hitting it. */
const OVER = 1.05;

/** Calories eaten as a share of the target, or null for a day with nothing logged. */
export type DayShare = (d: Date) => number | null;

function a11yDay(d: Date, today: Date, share: number | null): string {
  const rel = dayLabel(d, today);
  const name = rel === 'Today' || rel === 'Yesterday' ? `${rel}, ${longDate(d)}` : longDate(d);
  return share === null ? name : `${name}, ${Math.round(share * 100)}% of your calories`;
}

const lineColor = (c: Palette, share: number | null) =>
  share === null ? c.meterOff : share > OVER ? c.danger : statusColor(c, share);

/** The number of a day and the line under it. The day on screen is violet. */
function DayFace({ d, on, share, size }: { d: Date; on: boolean; share: number | null; size: number }) {
  const { c } = useTheme();
  return (
    <>
      <Big size={size} color={on ? c.onAccent : c.textSoft} maxFontSizeMultiplier={1.2}>{d.getDate()}</Big>
      <View style={{ width: 24, height: 5, borderRadius: 3, marginTop: 3, backgroundColor: on ? c.onAccent : lineColor(c, share) }} />
    </>
  );
}

// ─── The last seven days ───────────────────────────────────────────────────────

export function DayStrip({ today, selected, share, onSelect }: {
  today: Date; selected: Date; share: DayShare; onSelect: (d: Date) => void;
}) {
  const s = useStyles();
  return (
    <View style={s.strip}>
      {Array.from({ length: STRIP_DAYS }, (_, i) => addDays(today, i + 1 - STRIP_DAYS)).map(d => {
        const on = sameDay(d, selected);
        return (
          <PressableScale
            key={dateKey(d)}
            onPress={() => { if (!on) onSelect(d); }}
            haptic={on ? undefined : 'select'}
            accessibilityState={{ selected: on }}
            accessibilityLabel={a11yDay(d, today, share(d))}
            style={[s.stripDay, on && s.on]}
          >
            <Txt variant="caption" tone={on ? 'onAccent' : 'soft'} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {d.toLocaleDateString('en-US', { weekday: 'short' })}
            </Txt>
            <DayFace d={d} on={on} share={share(d)} size={23} />
          </PressableScale>
        );
      })}
    </View>
  );
}

// ─── A year of days, by month ──────────────────────────────────────────────────

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Month { key: string; label: string; days: Date[] }

/** Newest month first, its days in calendar order. */
function monthsBack(today: Date): Month[] {
  const months: Month[] = [];
  for (let i = 0; i < HISTORY_DAYS; i++) {
    const d = addDays(today, -i);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (months[months.length - 1]?.key !== key) {
      const year = d.getFullYear() === today.getFullYear() ? undefined : 'numeric';
      months.push({ key, label: d.toLocaleDateString('en-US', { month: 'long', year }), days: [] });
    }
    months[months.length - 1].days.unshift(d);
  }
  return months;
}

export interface PickerNotice { tone: Tone; text: string }

/**
 * Sheet with the past year as a calendar, newest month first. Shows two months at
 * first and more on request, so it opens quickly.
 */
export function DayPickerSheet({
  visible, onClose, title, intro, today, current, disabled, busy, notice, share, onPick,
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
  share: DayShare;
  onPick: (d: Date) => void;
}) {
  const s = useStyles();
  const { c } = useTheme();
  const [shown, setShown] = useState(MONTHS_FIRST);
  const months = monthsBack(today);

  return (
    <Sheet visible={visible} onClose={onClose} title={title} sub={intro}>
      {!!notice && (
        <Animated.View entering={FadeIn} style={s.notice} accessibilityLiveRegion="polite">
          <Txt variant="sub" tone={notice.tone}>{notice.text}</Txt>
        </Animated.View>
      )}
      <View style={s.week}>
        {WEEKDAYS.map(w => <Txt key={w} variant="caption" tone="muted" maxFontSizeMultiplier={1.2} style={s.weekday}>{w}</Txt>)}
      </View>
      {months.slice(0, shown).map((m, i) => (
        <View key={m.key}>
          <SectionTitle first={i === 0}>{m.label}</SectionTitle>
          <View style={s.grid}>
            {Array.from({ length: (m.days[0].getDay() + 6) % 7 }, (_, k) => <View key={k} style={s.slot} />)}
            {m.days.map(d => {
              const on = !!current && sameDay(d, current);
              const off = !!disabled && sameDay(d, disabled);
              const loading = !!busy && sameDay(d, busy);
              return (
                <View key={dateKey(d)} style={s.slot}>
                  <PressableScale
                    onPress={() => onPick(d)}
                    haptic="select"
                    disabled={off || !!busy}
                    accessibilityState={{ selected: on, disabled: off, busy: loading }}
                    accessibilityLabel={a11yDay(d, today, share(d))}
                    style={[s.cell, on && s.on, off && s.off]}
                  >
                    {loading
                      ? <ActivityIndicator size="small" color={on ? c.onAccent : c.text} />
                      : <DayFace d={d} on={on} share={share(d)} size={22} />}
                  </PressableScale>
                </View>
              );
            })}
          </View>
        </View>
      ))}
      {shown < months.length && (
        <Button
          label="Show earlier months"
          variant="secondary"
          size="md"
          haptic="select"
          onPress={() => setShown(n => n + MONTHS_MORE)}
          style={{ alignSelf: 'center', marginTop: space.xl }}
        />
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(c => ({
  // A little wider than the text under it
  strip: { flexDirection: 'row', gap: 5, marginHorizontal: -4 },
  stripDay: { flex: 1, minHeight: 66, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: c.panel },
  on: { backgroundColor: c.violet },
  off: { opacity: 0.4 },

  notice: { padding: space.md, marginBottom: space.md, borderRadius: radius.md, backgroundColor: c.panelHi },
  week: { flexDirection: 'row', marginHorizontal: -2.5, marginTop: space.xs, marginBottom: space.sm },
  weekday: { flex: 1, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -2.5, marginTop: 4 },
  slot: { width: `${100 / 7}%`, padding: 2.5 },
  cell: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: c.panelHi },
}));
