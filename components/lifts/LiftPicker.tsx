/**
 * "Add a lift": search, muscle groups, your favorites and every lift there is. The plus
 * adds a lift and turns into a check, so you can add several in one go; the row itself
 * opens the lift's page. A lift that is not in the list can be made at the end of it.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, ScrollView, SectionList, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BodyThumb } from '@/components/BodyArt';
import { NewLiftSheet, type SavedLift } from '@/components/log/NewLiftSheet';
import { Button, Icon, IconButton, PressableScale, Txt } from '@/components/ui';
import { ColourKey, Row, SectionTitle } from '@/components/ui/figures';
import { Chip } from '@/components/ui/forms';
import { Screen, ScreenHeader } from '@/components/ui/Screen';
import { CLOSE_MS } from '@/components/ui/Sheet';
import { EXERCISES, MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '@/constants/exercises';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { fetchCustomExercises } from '@/lib/database';
import { liftLook } from '@/lib/muscles';
import { useFavorites } from '@/lib/useFavorites';
import { font, haptic, layout, makeStyles, minHit, space, type, useTheme } from '@/theme';

export interface PickedLift { id: string; name: string; muscle: string }

/** Older lifts of your own were saved under one muscle instead of a group. */
const GROUP_OF: Record<string, Exercise['muscle']> = {
  Biceps: 'Arms', Triceps: 'Arms', Forearms: 'Arms',
  Glutes: 'Legs', Quads: 'Legs', Hamstrings: 'Legs', Calves: 'Legs',
};
const groupOf = (m: string | null | undefined): Exercise['muscle'] =>
  GROUP_OF[m ?? ''] ?? MUSCLE_GROUPS.find((g): g is Exercise['muscle'] => g !== 'All' && g === m) ?? 'Core';

/** The hearts load with the list, so rows never move under a thumb. A slow connection gets the list without them. */
const HEARTS_WAIT_MS = 1200;

/** "Triceps · Front Delt" as it reads in a sentence. */
const helpers = (secondary: string) => secondary.replace(/ · /g, ', ').toLowerCase()
  .replace(/\bdelt\b/g, 'delts').replace(/\bexternal rot\b/, 'rotator cuff').replace(/\b(vmo|tfl)\b/g, m => m.toUpperCase());

/** Names that start with what you typed come first, then names with a word that does. */
function matches(lift: Exercise, q: string): number {
  const name = lift.name.toLowerCase();
  if (name.startsWith(q)) return 3;
  if (name.includes(` ${q}`) || name.includes(`-${q}`)) return 2;
  return name.includes(q) || lift.muscle.toLowerCase().startsWith(q) ? 1 : 0;
}

function LiftRow({ lift, first, favorite, added, onOpen, onToggle, onFavorite }: {
  lift: Exercise;
  first: boolean;
  favorite: boolean;
  added: boolean;
  /** Missing for lifts without a page of their own: the row adds them. */
  onOpen?: () => void;
  onToggle: () => void;
  /** Missing for guests: favorites need an account. */
  onFavorite?: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const also = lift.isCustom ? 'your own' : helpers(lift.secondary);
  return (
    <Row
      first={first}
      big
      lead={<BodyThumb look={liftLook(lift)} />}
      title={lift.name}
      sub={(
        <Text maxFontSizeMultiplier={1.6} numberOfLines={1} style={s.works}>
          <Text style={{ color: c.accent, fontFamily: font.bold }}>{lift.muscle}</Text>
          {!!also && <>, <Text style={{ color: lift.isCustom ? c.textMuted : c.violet }}>{also}</Text></>}
        </Text>
      )}
      onPress={onOpen ?? onToggle}
      accessibilityLabel={onOpen ? `About ${lift.name}` : added ? `Take ${lift.name} out again` : `Add ${lift.name}`}
      accessibilityHint={`${lift.muscle}${also ? `, ${also}` : ''}`}
      right={(
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {onFavorite && (
            <PressableScale
              onPress={onFavorite}
              haptic="select"
              accessibilityLabel={favorite ? `Remove ${lift.name} from favorites` : `Add ${lift.name} to favorites`}
              accessibilityState={{ selected: favorite }}
              style={s.heart}
            >
              <Icon name={favorite ? 'heart' : 'heart-outline'} size={22} color={favorite ? c.danger : '#5A5A63'} />
            </PressableScale>
          )}
          <IconButton
            icon={added ? 'checkmark' : 'add'}
            label={added ? `Take ${lift.name} out again` : `Add ${lift.name}`}
            tone={added ? 'onAccent' : 'text'}
            onPress={onToggle}
            style={added ? { backgroundColor: c.accent, borderColor: c.accent } : undefined}
          />
        </View>
      )}
    />
  );
}

interface Section { key: 'favorites' | 'all'; title: string | null; data: Exercise[] }

export function LiftPicker({ muscle, addedIds, onToggle, onOpen, onBack, onDone, inModal }: {
  /** The muscle group to start on. */
  muscle?: string;
  /** Lifts added on this visit, by id. A lift that was added twice is in it twice. */
  addedIds: readonly string[];
  /** Adds the lift, or takes it out again when it was added on this visit. */
  onToggle: (lift: PickedLift) => void;
  /** Opens a lift's page. Left out where there is no way to get back here from it. */
  onOpen?: (id: string) => void;
  onBack: () => void;
  onDone: () => void;
  /** Inside a Modal, the sign-in sheet can only open once this list is gone. */
  inModal?: boolean;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { favorites, toggle, loading } = useFavorites();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [start] = useState<MuscleGroup>(() => (muscle ? groupOf(muscle) : 'All'));
  const [group, setGroup] = useState<MuscleGroup>(start);
  const [own, setOwn] = useState<Exercise[]>([]);
  const [ownFailed, setOwnFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const chips = useRef<ComponentRef<typeof ScrollView>>(null);

  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), HEARTS_WAIT_MS);
    return () => clearTimeout(t);
  }, []);

  const loadOwn = useCallback(() => {
    if (!userId) return;
    fetchCustomExercises(userId)
      .then(rows => {
        setOwnFailed(false);
        setOwn(rows.map(r => ({
          id: r.id, name: r.name, muscle: groupOf(r.primary_muscle_group), secondary: '', difficulty: 'Beginner', isCustom: true,
        })));
      })
      .catch(() => setOwnFailed(true));
  }, [userId]);
  useEffect(loadOwn, [loadOwn]);

  // Favorites keep the place they had when the list opened, so a heart never moves the row it is on
  const [pinned, setPinned] = useState<ReadonlySet<string> | null>(loading ? null : favorites);
  if (pinned === null && !loading) setPinned(favorites);
  const ready = !userId || pinned !== null || waited;

  const lifts = useMemo(() => [...own, ...EXERCISES], [own]);
  const q = query.trim().toLowerCase();
  const sections = useMemo((): Section[] => {
    const inGroup = group === 'All' ? lifts : lifts.filter(l => l.muscle === group);
    if (q) {
      const found = inGroup.map(l => ({ l, score: matches(l, q) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
      return [{ key: 'all', title: null, data: found.map(x => x.l) }];
    }
    const top = inGroup.filter(l => pinned?.has(l.id));
    return [
      ...(top.length > 0 ? [{ key: 'favorites' as const, title: 'Favorites', data: top }] : []),
      { key: 'all', title: group === 'All' ? 'All lifts' : `${group} lifts`, data: top.length > 0 ? inGroup.filter(l => !pinned?.has(l.id)) : inGroup },
    ];
  }, [lifts, group, q, pinned]);
  const nothing = sections.every(x => x.data.length === 0);

  const pick = (lift: PickedLift) => {
    Keyboard.dismiss();
    haptic(addedIds.includes(lift.id) ? 'select' : 'light');
    onToggle(lift);
  };

  const create = () => {
    Keyboard.dismiss();
    if (userId) { setCreating(true); return; }
    if (inModal) onBack();
    requireAccount(userId, 'exercise', { afterModal: inModal });
  };

  const created = (row: SavedLift) => {
    loadOwn();
    setCreating(false);
    // Once the form has slid away, so you see the lift go in
    setTimeout(() => onToggle({ id: row.id, name: row.name, muscle: groupOf(row.primary_muscle_group) }), CLOSE_MS);
  };

  return (
    <Screen>
      <ScreenHeader title="Add a lift" onBack={onBack} />

      <View style={[s.search, focused && { borderColor: c.text }]}>
        <Icon name="search-outline" size={22} color={focused || query ? c.text : '#8E8E96'} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={`Search ${lifts.length} lifts`}
          placeholderTextColor="#8E8E96"
          selectionColor={c.accentFg}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          maxFontSizeMultiplier={1.4}
          accessibilityLabel="Search lifts"
          style={s.input}
        />
        {!!query && <IconButton icon="close" label="Clear search" onPress={() => setQuery('')} filled={false} style={{ marginRight: -12 }} />}
      </View>

      <ScrollView
        ref={chips}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={s.chips}
        contentContainerStyle={{ paddingHorizontal: layout.screenPad, gap: 6 }}
        accessibilityRole="tablist"
        accessibilityLabel="Muscle group"
      >
        {MUSCLE_GROUPS.map(g => (
          <View key={g} onLayout={g === start && start !== 'All' ? e => chips.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 120), animated: false }) : undefined}>
            <Chip label={g} selected={group === g} onPress={() => setGroup(g)} />
          </View>
        ))}
      </ScrollView>

      <View style={{ flex: 1 }}>
        {ready && (
          <SectionList
            sections={sections}
            keyExtractor={item => item.id}
            stickySectionHeadersEnabled={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
            initialNumToRender={9}
            contentContainerStyle={[s.list, { paddingBottom: addedIds.length > 0 ? 16 : insets.bottom + 64 }]}
            renderSectionHeader={({ section }) => (section.title ? (
              <SectionTitle
                style={{ marginTop: section === sections[0] ? 18 : 22 }}
                note={section === sections[0] ? <ColourKey items={[{ color: c.accent, label: 'Main' }, { color: c.violet, label: 'Helps' }]} /> : undefined}
              >
                {section.title}
              </SectionTitle>
            ) : <View style={{ height: 12 }} />)}
            renderItem={({ item, index }) => (
              <LiftRow
                lift={item}
                first={index === 0}
                favorite={favorites.has(item.id)}
                added={addedIds.includes(item.id)}
                onOpen={onOpen && !item.isCustom ? () => { Keyboard.dismiss(); onOpen(item.id); } : undefined}
                onToggle={() => pick(item)}
                onFavorite={userId ? () => toggle(item.id) : undefined}
              />
            )}
            ListFooterComponent={(
              <>
                {nothing && (
                  <Txt tone="soft" style={{ marginTop: 6, lineHeight: 24 }}>
                    {q
                      ? group === 'All' ? `No lift is called "${query.trim()}".` : `No ${group.toLowerCase()} lift is called "${query.trim()}".`
                      : `No ${group.toLowerCase()} lifts yet.`}
                  </Txt>
                )}
                {nothing && !!q && group !== 'All' && (
                  <Button label="Search every muscle group" size="md" variant="secondary" haptic="select" onPress={() => setGroup('All')} style={{ marginTop: 14 }} />
                )}
                {ownFailed && (
                  <View style={s.failed} accessibilityLiveRegion="polite">
                    <Txt variant="sub" tone="muted" style={{ flex: 1 }}>Your own lifts did not load.</Txt>
                    <PressableScale onPress={loadOwn} haptic="select" accessibilityLabel="Load your own lifts again" style={s.retry}>
                      <Txt variant="subStrong">Try again</Txt>
                    </PressableScale>
                  </View>
                )}
                <PressableScale onPress={create} haptic="select" accessibilityLabel="Create your own lift" style={s.create}>
                  <View style={{ flex: 1 }}>
                    <Txt variant="bodyStrong">Not in the list?</Txt>
                    <Txt variant="sub" tone="muted" style={{ marginTop: 2 }}>Create your own lift</Txt>
                  </View>
                  <View style={s.plus}><Icon name="add" size={22} color={c.text} /></View>
                </PressableScale>
              </>
            )}
          />
        )}
        {addedIds.length === 0 && <View pointerEvents="none" style={[s.fade, { height: insets.bottom + 50 }]} />}
      </View>

      {addedIds.length > 0 && (
        <View style={[s.dock, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>
          <Button label={`Done, ${addedIds.length} added`} haptic="select" onPress={onDone} />
        </View>
      )}

      <NewLiftSheet visible={creating} onClose={() => setCreating(false)} onCreated={created} startName={nothing ? query.trim() : ''} />
    </Screen>
  );
}

const useStyles = makeStyles(c => ({
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: layout.field, marginHorizontal: layout.screenPad, paddingHorizontal: 16,
    borderRadius: 16, borderWidth: 1.5, borderColor: c.panelHiBorder, backgroundColor: c.field,
  },
  input: { ...type.body, flex: 1, color: c.text, minHeight: 50, paddingVertical: 0, outlineStyle: 'solid', outlineWidth: 0 },
  // flexShrink 0: otherwise the long list below squeezes the row and clips the chips
  chips: { flexGrow: 0, flexShrink: 0, marginTop: 12 },
  list: { paddingHorizontal: layout.screenPad },
  works: { fontFamily: font.semibold, fontSize: 15, lineHeight: 19, color: c.textMuted, marginTop: 4 },
  heart: { width: minHit, height: minHit, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  failed: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 14 },
  retry: { minHeight: minHit, justifyContent: 'center', paddingLeft: space.md },
  create: {
    flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18, padding: 16,
    borderRadius: 24, backgroundColor: c.panel, boxShadow: c.panelEdge,
  },
  plus: {
    width: minHit, height: minHit, borderRadius: minHit / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.panelHi, borderWidth: 1.5, borderColor: c.panelHiBorder,
  },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, #000000 74%)' },
  dock: { paddingTop: 10, paddingHorizontal: layout.dockPad, backgroundColor: c.bg },
}));
