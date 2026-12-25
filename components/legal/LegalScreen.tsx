/** A scrolling page for a legal document (Terms of Service, Privacy Policy). */

import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Txt } from '@/components/ui';
import { SectionTitle } from '@/components/ui/figures';
import { BottomShade, Screen, ScreenHeader } from '@/components/ui/Screen';
import { LEGAL, type LegalDocument } from '@/constants/legal';
import { layout, useTheme } from '@/theme';

const TEXT = { lineHeight: 25.5 } as const;
const PARA_GAP = 12;

/** "Account: your email address" is a name and what belongs to it. A longer start, or one with a bracket, is a plain sentence. */
const NAMED = /^([A-Z][^:.()]{2,34}): (\S)([\s\S]*)$/;
const BULLET = '• ';

function Paragraph({ children, first }: { children: string; first: boolean }) {
  const { c } = useTheme();
  const named = NAMED.exec(children);
  // Named facts and bullets are a list between hairlines
  if (!named && !children.startsWith(BULLET)) return <Txt tone="soft" style={[TEXT, { marginTop: first ? 0 : PARA_GAP }]}>{children}</Txt>;
  return (
    <View style={{ paddingVertical: PARA_GAP, ...(!first && { borderTopWidth: 1, borderTopColor: c.line }) }}>
      {named && <Txt variant="bodyStrong" tone="violet" style={{ marginBottom: 3 }}>{named[1]}</Txt>}
      <Txt tone="soft" style={TEXT}>{named ? named[2].toUpperCase() + named[3] : children.slice(BULLET.length)}</Txt>
    </View>
  );
}

export function LegalScreen({ doc }: { doc: LegalDocument }) {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ScreenHeader title={doc.title} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: layout.screenPad, paddingBottom: insets.bottom + 56 }}>
        <Txt variant="sub" tone="muted" style={{ marginBottom: 14 }}>Last updated {LEGAL.updated}</Txt>
        <Txt tone="soft" style={TEXT}>{doc.intro}</Txt>
        {doc.sections.map(section => (
          <View key={section.heading}>
            <SectionTitle>{section.heading}</SectionTitle>
            {section.body.map((para, i) => <Paragraph key={i} first={i === 0}>{para}</Paragraph>)}
          </View>
        ))}
      </ScrollView>
      <BottomShade />
    </Screen>
  );
}
