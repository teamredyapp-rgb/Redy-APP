/**
 * Food search, over the whole screen. Before you type: favorites and what you had lately.
 * After: your own foods that match, then the food database.
 */

import { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, PressableScale, Txt } from '@/components/ui';
import { SectionTitle } from '@/components/ui/figures';
import { EmptyState, ErrorState } from '@/components/ui/Screen';
import { font, layout, makeStyles, minHit, radius, space, type, useTheme } from '@/theme';
import { OFF_SITE } from './api';
import { AgainRow, ResultRow, ResultsSkeleton } from './FoodRows';
import { MacroKey } from './Macros';
import { CopyRow } from './MealGroups';
import type { FoodResult, MealType } from './types';
import { MIN_QUERY, useFoodSearch } from './useFoodSearch';

/** Every word typed starts a word in the food's name or brand. */
function matches(food: FoodResult, words: string[]): boolean {
  const text = ` ${food.name} ${food.brand}`.toLowerCase();
  return words.every(w => text.includes(` ${w}`));
}

/** Credit for the food data, with a link to where it comes from. */
function Attribution() {
  const s = useStyles();
  return (
    <PressableScale
      onPress={() => { void Linking.openURL(OFF_SITE).catch(() => {}); }}
      accessibilityRole="link"
      accessibilityLabel="Food data from Open Food Facts. Opens the website"
      style={s.credit}
    >
      <Txt variant="sub" tone="muted">Food data from <Text style={s.link}>Open Food Facts</Text> (ODbL)</Txt>
    </PressableScale>
  );
}

export function SearchPage({ favorites, recents, meal, forMeal, day, eaten, onOpen, onAddAgain, onBarcode, onCopy, onClose }: {
  favorites: FoodResult[];
  /** What you had lately, without the favorites. */
  recents: FoodResult[];
  /** The meal foods go to. */
  meal: MealType;
  /** Search was opened from this meal's plus. */
  forMeal: MealType | null;
  /** The day foods go to, when it is not today. */
  day?: string;
  /** "you had it Friday", for a food in your log. */
  eaten: (name: string) => string | undefined;
  onOpen: (f: FoodResult) => void;
  onAddAgain: (f: FoodResult) => void;
  onBarcode: () => void;
  onCopy: (m: MealType) => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const { q, status, results, error, retry } = useFoodSearch(query);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const own = words.length ? [...favorites, ...recents].filter(f => matches(f, words)) : [];
  const ownIds = new Set(own.map(f => f.id));
  const found = [...own, ...results.filter(f => !ownIds.has(f.id))];
  const goesTo = [forMeal?.toLowerCase(), day].filter(Boolean).join(', ');

  const rows = found.map((f, i) => <ResultRow key={f.id} food={f} first={i === 0} eaten={eaten(f.name)} onOpen={onOpen} />);
  const again = (list: FoodResult[]) => list.map((f, i) => (
    <AgainRow key={f.id} food={f} meal={meal} first={i === 0} onOpen={onOpen} onAdd={onAddAgain} />
  ));

  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={[s.page, { paddingTop: insets.top }]}>
      <View style={s.top}>
        <View style={[s.field, focused && { borderColor: c.text }]}>
          <Icon name="search-outline" size={22} color={focused ? c.text : c.textMuted} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Search foods or brands"
            placeholderTextColor={c.textMuted}
            selectionColor={c.text}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Search foods or brands"
            maxFontSizeMultiplier={1.5}
            style={s.input}
          />
          {status === 'loading' && <ActivityIndicator size="small" color={c.text} accessibilityLabel="Searching" />}
          {query.length > 0 && (
            <PressableScale onPress={() => setQuery('')} accessibilityLabel="Clear search" style={s.clear}>
              <Icon name="close" size={22} color={c.text} />
            </PressableScale>
          )}
        </View>
        <PressableScale onPress={onClose} accessibilityLabel="Cancel search" style={s.cancel}>
          <Txt variant="button" maxFontSizeMultiplier={1.3}>Cancel</Txt>
        </PressableScale>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 14, paddingHorizontal: layout.screenPad, paddingBottom: insets.bottom + 64 }}
      >
        {!!goesTo && <Txt variant="subStrong" tone="violet" style={{ marginBottom: 10 }}>Adding to {goesTo}</Txt>}

        {!q ? (
          <>
            {favorites.length > 0 && <SectionTitle first note={<MacroKey />}>Favorites</SectionTitle>}
            {again(favorites)}
            {recents.length > 0 && <SectionTitle first={!favorites.length} note={favorites.length ? undefined : <MacroKey />}>Lately</SectionTitle>}
            {again(recents)}
            {!favorites.length && !recents.length && (
              <EmptyState
                icon="search-outline"
                title="Search foods and brands"
                body="Foods you log show up here next time."
              />
            )}
            {forMeal && <View style={s.copy}><CopyRow meal={forMeal} onCopy={onCopy} /></View>}
          </>
        ) : (
          <>
            {(found.length > 0 || status === 'loading') && (
              <SectionTitle first note={<MacroKey />}>{status === 'loading' ? 'Searching' : `${found.length} found`}</SectionTitle>
            )}
            {rows}
            {status === 'loading' && <ResultsSkeleton rows={own.length ? 3 : 6} />}
            {status === 'short' && (
              <Txt variant="sub" tone="muted" accessibilityLiveRegion="polite" style={{ marginTop: 10 }}>
                Type at least {MIN_QUERY} letters to search every food.
              </Txt>
            )}
            {status === 'error' && (
              <ErrorState
                title={error === 'timeout' ? 'Search took too long' : 'No answer from the food database'}
                body={error === 'timeout' ? 'The food database is slow right now.' : 'Check your connection, then try again.'}
                onRetry={retry}
              />
            )}
            {status === 'done' && found.length === 0 && (
              <EmptyState
                icon="search-outline"
                title={`Nothing for "${q}"`}
                body="Try a shorter name or a brand. For packaged food, scan its barcode."
                actionLabel="Scan a barcode"
                actionIcon="barcode-outline"
                onAction={onBarcode}
              />
            )}
            {status === 'done' && results.length > 0 && <Attribution />}
          </>
        )}
      </ScrollView>
      <View pointerEvents="none" style={[s.fade, { height: insets.bottom + 50 }]} />
    </Animated.View>
  );
}

const useStyles = makeStyles(c => ({
  page: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6, paddingHorizontal: layout.screenPad },
  field: {
    flex: 1, minHeight: layout.field, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: space.lg, paddingRight: 5,
    borderRadius: radius.md, borderWidth: 1.5, borderColor: c.panelHiBorder, backgroundColor: c.field,
  },
  input: { ...type.body, flex: 1, minWidth: 0, minHeight: 50, paddingVertical: 0, color: c.text, outlineStyle: 'solid', outlineWidth: 0 },
  clear: { width: minHit, height: minHit, alignItems: 'center', justifyContent: 'center' },
  cancel: { minHeight: minHit, justifyContent: 'center' },
  copy: { marginTop: 22, borderTopWidth: 1, borderTopColor: c.line },
  credit: { minHeight: minHit, justifyContent: 'center', marginTop: 10 },
  link: { fontFamily: font.bold, color: c.textSoft, textDecorationLine: 'underline' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, #000000 74%)' },
}));
