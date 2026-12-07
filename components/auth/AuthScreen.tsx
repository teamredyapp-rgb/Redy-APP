/**
 * Layout shared by the sign-in screens: safe area on every edge, scrolling
 * content, and a footer for the main button that stays pinned above the
 * keyboard so it is never covered and always within thumb reach.
 */

import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/BackButton';
import { Screen } from '@/components/ui/Screen';
import { layout, minHit, space } from '@/theme';

const EDGES = ['top', 'bottom', 'left', 'right'] as const;

export function AuthScreen({
  children, footer, onBack, backLabel,
}: {
  children: ReactNode;
  /** The screen's main button, plus any notice that belongs right above it. */
  footer?: ReactNode;
  /** Shows a back arrow at the top left. */
  onBack?: () => void;
  backLabel?: string;
}) {
  return (
    <Screen edges={EDGES}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        {onBack && (
          <View style={styles.topBar}>
            <BackButton label={backLabel} onPress={onBack} />
          </View>
        )}
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[styles.content, onBack && styles.contentUnderBar]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {/* Grows upward when a notice appears, so the button itself never moves */}
        {footer && <View style={styles.footer}>{footer}</View>}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: { minHeight: minHit + space.sm, justifyContent: 'center', paddingHorizontal: layout.screenPad - space.sm },
  content: { flexGrow: 1, paddingHorizontal: layout.screenPad, paddingTop: space.xxxl, paddingBottom: space.lg },
  contentUnderBar: { paddingTop: space.lg },
  footer: { paddingHorizontal: layout.screenPad, paddingTop: space.sm, paddingBottom: space.lg },
});
