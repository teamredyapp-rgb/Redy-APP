/**
 * What shows under the search field while search is in use: favorites and
 * recents before typing, then loading, error, no results or the results list.
 */

import { Ionicons } from '@expo/vector-icons';
import { Linking, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Panel, PressableScale, SectionLabel, Txt } from '@/components/ui';
import { EmptyState, ErrorState } from '@/components/ui/Screen';
import { makeStyles, minHit, space, spring, useTheme } from '@/theme';
import { AddAgain } from './AddAgain';
import { OFF_SITE, type SearchError } from './api';
import { FoodResultRow, ResultsSkeleton } from './FoodRows';
import type { FoodResult, MealType } from './types';
import { MIN_QUERY, type SearchStatus } from './useFoodSearch';

const fadeIn = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);

/** Credit for the food data, with a real link to the source. */
function Attribution() {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.attribution}>
      <Ionicons name="information-circle-outline" size={20} color={c.textMuted} />
      <Txt variant="caption" tone="muted" style={s.flex}>Food data from</Txt>
      <PressableScale
        onPress={() => { void Linking.openURL(OFF_SITE).catch(() => {}); }}
        accessibilityRole="link"
        accessibilityLabel="Open Food Facts website"
        style={s.link}
      >
        <Txt variant="subStrong" tone="accent">Open Food Facts</Txt>
      </PressableScale>
      <Txt variant="caption" tone="muted">(ODbL)</Txt>
    </View>
  );
}

export function SearchPanel({
  query, status, results, error, onRetry, onOpen, onAddAgain, onBarcode,
  favorites, recents, meal, context,
}: {
  query: string;
  status: SearchStatus;
  results: FoodResult[];
  error: SearchError | null;
  onRetry: () => void;
  onOpen: (f: FoodResult) => void;
  onAddAgain: (f: FoodResult) => void;
  onBarcode: () => void;
  favorites: FoodResult[];
  recents: FoodResult[];
  /** The meal foods go to. */
  meal: MealType;
  /** Where foods will be logged, when it is worth saying (another day or a chosen meal). */
  context?: string;
}) {
  const s = useStyles();

  let body;
  if (status === 'short') {
    const hasLists = favorites.length > 0 || recents.length > 0;
    body = (
      <View style={s.gap}>
        {query.length > 0 && (
          <Txt variant="sub" tone="muted" accessibilityLiveRegion="polite">
            Type at least {MIN_QUERY} letters to search.
          </Txt>
        )}
        {hasLists ? (
          <AddAgain favorites={favorites} recents={recents} meal={meal} onOpen={onOpen} onAdd={onAddAgain} />
        ) : query.length === 0 ? (
          <EmptyState
            icon="search-outline"
            title="Search foods and brands"
            body="Type a food or brand name. Foods you log show up here next time."
          />
        ) : null}
      </View>
    );
  } else if (status === 'loading') {
    body = <Panel style={s.listPanel}><ResultsSkeleton /></Panel>;
  } else if (status === 'error') {
    body = (
      <Panel>
        <ErrorState
          title={error === 'timeout' ? 'Search took too long' : "Couldn't reach the food database"}
          body={error === 'timeout' ? 'The food database is slow right now. Try again.' : 'Check your connection, then try again.'}
          onRetry={onRetry}
        />
      </Panel>
    );
  } else if (results.length === 0) {
    body = (
      <Panel>
        <EmptyState
          icon="search-outline"
          title={`No results for “${query.trim()}”`}
          body="Check the spelling, try a shorter name or a brand. Packaged food? Scan its barcode."
          actionLabel="Scan a barcode"
          actionIcon="barcode-outline"
          onAction={onBarcode}
        />
      </Panel>
    );
  } else {
    body = (
      <View>
        <View style={s.head}>
          <SectionLabel>Results</SectionLabel>
          <Txt variant="numSm" tone="muted">{results.length}</Txt>
        </View>
        <Panel style={s.listPanel}>
          {results.map((f, i) => (
            <FoodResultRow key={f.id} food={f} onPress={onOpen} divider={i < results.length - 1} />
          ))}
        </Panel>
        <Attribution />
      </View>
    );
  }

  return (
    <View style={s.gap}>
      {!!context && <Txt variant="subStrong" tone="accent">{context}</Txt>}
      <Animated.View key={status} entering={fadeIn}>{body}</Animated.View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  gap: { gap: space.md },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  listPanel: { paddingVertical: space.xs },
  attribution: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    marginTop: space.sm, paddingTop: space.xs, borderTopWidth: 1, borderTopColor: c.line,
  },
  link: { minHeight: minHit, justifyContent: 'center', paddingHorizontal: space.sm },
}));
