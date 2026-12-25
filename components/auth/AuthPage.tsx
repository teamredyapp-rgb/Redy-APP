/**
 * The page every screen before the app is on: a Redy pass at the top, then a big
 * title, the form, and the lime button with quieter ways on under it.
 */

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import { PageName } from '@/components/ui/figures';
import { StagePage } from '@/components/ui/StagePage';
import { Pass, type PassProps } from './Pass';
import { TextLink } from './pieces';

export interface AuthLink { label: string; onPress: () => void; accessibilityLabel?: string }

/** One field of a form, with the space above it. */
export function Field({ children }: { children: ReactNode }) {
  return <View style={styles.field}>{children}</View>;
}

export function AuthPage({ pass, end, title, size = 84, sub, lift, onBack, backLabel, children, footer, links = [] }: {
  pass: PassProps;
  /** Where the title starts under the pass, on the drawn screen. */
  end: number;
  title: string;
  size?: number;
  sub?: ReactNode;
  lift?: number;
  onBack?: () => void;
  backLabel?: string;
  children?: ReactNode;
  footer: ReactNode;
  /** One is centred, two stand at either side. */
  links?: readonly AuthLink[];
}) {
  return (
    <StagePage
      art={{ drawing: <Pass {...pass} />, end }}
      onBack={onBack}
      backLabel={backLabel}
      lift={lift}
      footer={footer}
      links={links.length > 0 && (
        <View style={[styles.links, links.length === 1 && styles.oneLink]}>
          {links.map(l => <TextLink key={l.label} {...l} />)}
        </View>
      )}
    >
      <PageName size={size} line={0.84}>{title}</PageName>
      {sub != null && <Txt tone="soft" style={styles.sub}>{sub}</Txt>}
      {children}
    </StagePage>
  );
}

const styles = StyleSheet.create({
  field: { marginTop: 12 },
  sub: { lineHeight: 24, marginTop: 8 },
  links: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8, paddingHorizontal: 6 },
  oneLink: { justifyContent: 'center' },
});
