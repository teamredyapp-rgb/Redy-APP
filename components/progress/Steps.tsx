/** The steps of one badge in a line, bronze to gold: a tick on the ones you have. */

import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, Txt } from '@/components/ui';
import { Big } from '@/components/ui/figures';
import type { BadgeState } from '@/lib/achievements';
import { METAL, metalFill, threeSteps } from './badges';

const DOT = 26;

export function Steps({ badge, badges }: { badge: BadgeState; badges: readonly BadgeState[] }) {
  const steps = threeSteps(badge, badges);
  if (steps.length === 0) return null;
  return (
    <View style={styles.line}>
      {steps.map((b, i) => (
        <Fragment key={b.id}>
          {i > 0 && <View style={styles.rail} />}
          <View accessible accessibilityLabel={`${b.tier}, ${b.target}, ${b.unlocked ? 'earned' : 'not yet'}`} style={styles.step}>
            <View style={[styles.dot, b.unlocked ? { backgroundImage: metalFill(b.tier) } : { borderWidth: 2.5, borderColor: METAL[b.tier][1] }]}>
              {b.unlocked && <Icon name="checkmark" size={16} color="#1E0E04" />}
            </View>
            <View>
              <Big size={22} color={METAL[b.tier][1]} maxFontSizeMultiplier={1.1}>{b.target}</Big>
              <Txt variant="caption" tone="muted" maxFontSizeMultiplier={1.1}>{b.tier}</Txt>
            </View>
          </View>
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  rail: { flex: 1, height: 3, borderRadius: 2, backgroundColor: '#2A2A30' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center' },
});
