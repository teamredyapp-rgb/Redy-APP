/** A scrolling page for a legal document (Terms of Service, Privacy Policy). */

import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Txt } from '@/components/ui';
import { Screen, ScreenHeader } from '@/components/ui/Screen';
import { LEGAL, type LegalDocument } from '@/constants/legal';
import { layout, space } from '@/theme';

export function LegalScreen({ doc }: { doc: LegalDocument }) {
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ScreenHeader title={doc.title} />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: layout.screenPad,
          paddingTop: space.md,
          paddingBottom: insets.bottom + space.xxl,
          gap: space.xl,
        }}
      >
        <View style={{ gap: space.sm }}>
          <Txt variant="caption" tone="muted">Last updated {LEGAL.updated}</Txt>
          <Txt variant="body">{doc.intro}</Txt>
        </View>

        {doc.sections.map((section) => (
          <View key={section.heading} style={{ gap: space.sm }}>
            <Txt variant="heading" accessibilityRole="header">{section.heading}</Txt>
            {section.body.map((para, i) => {
              const bullet = para.startsWith('• ');
              return (
                <View key={i} style={bullet ? { flexDirection: 'row', gap: space.sm, paddingLeft: space.sm } : undefined}>
                  {bullet && <Txt variant="body" tone="muted" importantForAccessibility="no">{'•'}</Txt>}
                  <Txt variant="body" style={bullet ? { flex: 1 } : undefined}>{bullet ? para.slice(2) : para}</Txt>
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
