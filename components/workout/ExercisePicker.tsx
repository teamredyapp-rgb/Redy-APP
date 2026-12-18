/**
 * Full-screen exercise list for the logger: search, muscle filter, favourites,
 * your custom exercises and "create custom exercise". Tapping a row adds the
 * exercise; the heart and info buttons sit on the right of each row.
 */

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, ScrollView, SectionList, TextInput, View } from 'react-native';

import { Button, IconButton, PressableScale, SectionLabel, Txt } from '@/components/ui';
import { Chip, ChipWrap, TextField } from '@/components/ui/forms';
import { EmptyState, Screen, ScreenHeader } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { EXERCISES, MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '@/constants/exercises';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { fetchCustomExercises, insertCustomExercise } from '@/lib/database';
import { layout, makeStyles, minHit, radius, space, type, useTheme } from '@/theme';

/** Same groups the list filters by, so custom exercises appear under the right chip. */
const MUSCLES = MUSCLE_GROUPS.filter((m): m is Exclude<MuscleGroup, 'All'> => m !== 'All');

/** Older custom exercises used specific muscles: map them onto the list's groups. */
const MUSCLE_ALIASES: Record<string, Exercise['muscle']> = {
  Biceps: 'Arms', Triceps: 'Arms', Forearms: 'Arms',
  Glutes: 'Legs', Quads: 'Legs', Hamstrings: 'Legs', Calves: 'Legs',
};
const toMuscleGroup = (m: string | undefined | null): Exercise['muscle'] =>
  MUSCLE_ALIASES[m ?? ''] ?? ((MUSCLES as readonly string[]).includes(m ?? '') ? (m as Exercise['muscle']) : 'Core');

/** Wait for a sheet inside the picker to finish closing before the picker itself closes (iOS). */
const SHEET_CLOSE_MS = 360;

// ─── Row ───────────────────────────────────────────────────────────────────────

function PickerRow({
  exercise, isFavorite, onAdd, onToggleFavorite, onInfo,
}: {
  exercise: Exercise;
  isFavorite: boolean;
  onAdd: () => void;
  /** Missing for guests: favourites need an account. */
  onToggleFavorite?: () => void;
  /** Missing for custom exercises: they have no detail page. */
  onInfo?: () => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const meta = [
    exercise.muscle,
    exercise.isCustom ? 'Custom' : exercise.difficulty,
    exercise.secondary.replace(/ · /g, ', '),
  ].filter(Boolean).join(' · ');
  return (
    // Siblings, not nested: the row adds the exercise, the heart and info buttons act on their own
    <View style={s.row}>
      <PressableScale
        onPress={onAdd}
        accessibilityLabel={`Add ${exercise.name}`}
        accessibilityHint={meta}
        style={s.rowText}
      >
        <Txt variant="bodyStrong" numberOfLines={2}>{exercise.name}</Txt>
        <Txt variant="caption" tone="muted" numberOfLines={1}>{meta}</Txt>
      </PressableScale>
      {onToggleFavorite && (
        <PressableScale
          onPress={onToggleFavorite}
          accessibilityLabel={isFavorite ? `Remove ${exercise.name} from favourites` : `Add ${exercise.name} to favourites`}
          accessibilityState={{ selected: isFavorite }}
          style={s.rowBtn}
        >
          <Ionicons name={isFavorite ? 'heart' : 'heart-outline'} size={22} color={isFavorite ? c.accentFg : c.textMuted} />
        </PressableScale>
      )}
      {onInfo && (
        <PressableScale onPress={onInfo} accessibilityLabel={`About ${exercise.name}`} style={s.rowBtn}>
          <Ionicons name="information-circle-outline" size={22} color={c.textMuted} />
        </PressableScale>
      )}
      <PressableScale onPress={onAdd} accessible={false} style={s.rowBtn}>
        <Ionicons name="add-circle-outline" size={24} color={c.accentFg} />
      </PressableScale>
    </View>
  );
}

// ─── Create a custom exercise ──────────────────────────────────────────────────

function CreateExerciseSheet({
  visible, onClose, onCreated,
}: { visible: boolean; onClose: () => void; onCreated: (ex: Exercise) => void }) {
  const { userId } = useAuth();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState<Exercise['muscle']>('Chest');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) { setError('Give the exercise a name.'); return; }
    if (!userId) return;
    setError('');
    setSaving(true);
    try {
      const row = await insertCustomExercise({
        user_id: userId,
        name: trimmed,
        primary_muscle_group: muscle,
        equipment_type: 'Other',
        notes: '',
      });
      onCreated({
        id: row.id,
        name: row.name,
        muscle: toMuscleGroup(row.primary_muscle_group ?? muscle),
        secondary: '',
        difficulty: 'Beginner',
        isCustom: true,
      });
    } catch {
      setError("Couldn't save the exercise. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="New custom exercise"
      footer={<Button label="Add exercise" icon="add" onPress={() => { void save(); }} loading={saving} />}
    >
      <View style={{ gap: space.xl }}>
        <TextField
          label="Name"
          value={name}
          onChangeText={t => { setName(t); if (error) setError(''); }}
          placeholder="Cable fly variation"
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          error={error || undefined}
        />
        <View style={{ gap: space.sm }}>
          <Txt variant="subStrong">Muscle group</Txt>
          <ChipWrap>
            {MUSCLES.map(m => <Chip key={m} label={m} selected={muscle === m} onPress={() => setMuscle(m)} />)}
          </ChipWrap>
        </View>
      </View>
    </Sheet>
  );
}

// ─── Picker ────────────────────────────────────────────────────────────────────

type Section = { key: 'fav' | 'all'; title: string | null; data: Exercise[] };

export function ExercisePicker({
  visible, onClose, onAdd, favorites, onToggleFavorite,
}: {
  visible: boolean;
  onClose: () => void;
  onAdd: (ex: Exercise) => void;
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
}) {
  const { c } = useTheme();
  const s = useStyles();
  const { userId } = useAuth();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MuscleGroup>('All');
  const [custom, setCustom] = useState<Exercise[]>([]);
  const [customFailed, setCustomFailed] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createKey, setCreateKey] = useState(0);
  const afterClose = useRef<(() => void) | null>(null);

  const loadCustom = useCallback(() => {
    if (!userId) return;
    fetchCustomExercises(userId)
      .then(rows => {
        setCustomFailed(false);
        setCustom(rows.map(r => ({
          id: r.id,
          name: r.name,
          muscle: toMuscleGroup(r.primary_muscle_group),
          secondary: '',
          difficulty: 'Beginner' as const,
          isCustom: true,
        })));
      })
      .catch(() => setCustomFailed(true));
  }, [userId]);

  useEffect(() => { if (visible) loadCustom(); }, [visible, loadCustom]);

  const all = useMemo(() => [...custom, ...EXERCISES], [custom]);
  const q = query.trim().toLowerCase();
  const favs = useMemo(() => all.filter(e => favorites.has(e.id)), [all, favorites]);
  const filtered = useMemo(() => {
    const pool = filter === 'All' ? all : all.filter(e => e.muscle === filter);
    return q ? pool.filter(e => e.name.toLowerCase().includes(q) || e.muscle.toLowerCase().includes(q)) : pool;
  }, [all, filter, q]);

  const showFavs = favs.length > 0 && !q;
  const sections: Section[] = [
    ...(showFavs ? [{ key: 'fav' as const, title: 'Favourites', data: favs }] : []),
    { key: 'all', title: showFavs ? 'All exercises' : null, data: filtered },
  ];

  /** Close, then run `next` once the modal is gone (iOS can't present over a closing modal). */
  const closeThen = (next: () => void) => {
    if (Platform.OS === 'ios') afterClose.current = next;
    onClose();
    if (Platform.OS !== 'ios') next();
  };

  const openCreate = () => {
    if (!userId) { onClose(); requireAccount(userId, 'exercise', { afterModal: true }); return; }
    setCreateKey(k => k + 1);
    setCreateOpen(true);
  };

  const onCreated = (ex: Exercise) => {
    loadCustom();
    setCreateOpen(false);
    // Add (which closes the picker) only after the sheet has closed: closing two modals at once blanks the screen on iOS
    setTimeout(() => onAdd(ex), SHEET_CLOSE_MS);
  };

  const clearAll = () => { setQuery(''); setFilter('All'); };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={() => { const next = afterClose.current; afterClose.current = null; next?.(); }}
      statusBarTranslucent
    >
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <ScreenHeader title="Add exercise" onBack={onClose} backLabel="Close the exercise list" />

        <View style={s.search}>
          <Ionicons name="search-outline" size={20} color={c.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search exercises"
            placeholderTextColor={c.textMuted}
            selectionColor={c.accentFg}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            maxFontSizeMultiplier={1.4}
            accessibilityLabel="Search exercises"
            style={s.searchInput}
          />
          {!!query && <IconButton icon="close-circle" label="Clear search" onPress={() => setQuery('')} filled={false} tone="muted" />}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.filters}
          contentContainerStyle={s.filtersContent}
          accessibilityRole="tablist"
          accessibilityLabel="Muscle group"
        >
          {MUSCLE_GROUPS.map(mg => <Chip key={mg} label={mg} selected={filter === mg} onPress={() => setFilter(mg)} />)}
        </ScrollView>

        <SectionList
          sections={sections}
          keyExtractor={item => item.id}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.list}
          renderSectionHeader={({ section }) => (section.title ? <SectionLabel style={s.sectionLabel}>{section.title}</SectionLabel> : null)}
          renderSectionFooter={({ section }) => (section.key === 'all' && section.data.length === 0 ? (
            <EmptyState
              icon="search-outline"
              title={q ? `Nothing matches "${query.trim()}"` : `No ${filter.toLowerCase()} exercises yet`}
              body={filter !== 'All'
                ? 'Check the spelling or search all muscle groups. You can also create it as a custom exercise below.'
                : 'Check the spelling, or create it as a custom exercise below.'}
              actionLabel={filter !== 'All' ? 'Search all muscle groups' : 'Clear search'}
              actionIcon="refresh"
              onAction={filter !== 'All' ? () => setFilter('All') : clearAll}
            />
          ) : null)}
          renderItem={({ item }) => (
            <PickerRow
              exercise={item}
              isFavorite={favorites.has(item.id)}
              onAdd={() => onAdd(item)}
              onToggleFavorite={userId ? () => onToggleFavorite(item.id) : undefined}
              onInfo={item.isCustom ? undefined : () => closeThen(() => router.push({ pathname: '/exercise/[id]', params: { id: item.id } }))}
            />
          )}
          ListFooterComponent={(
            <View style={s.footer}>
              {customFailed && (
                <View style={s.notice} accessibilityLiveRegion="polite">
                  <Ionicons name="cloud-offline-outline" size={20} color={c.warn} />
                  <Txt variant="sub" tone="muted" style={{ flex: 1 }}>Couldn&apos;t load your custom exercises.</Txt>
                  <PressableScale onPress={loadCustom} accessibilityLabel="Try loading custom exercises again" style={s.retry}>
                    <Txt variant="subStrong" tone="accent">Try again</Txt>
                  </PressableScale>
                </View>
              )}
              <PressableScale onPress={openCreate} accessibilityLabel="Create custom exercise" style={s.create}>
                <Ionicons name="add-circle-outline" size={24} color={c.accentFg} />
                <View style={{ flex: 1 }}>
                  <Txt variant="bodyStrong">Create custom exercise</Txt>
                  <Txt variant="sub" tone="muted">Not in the list? Add your own</Txt>
                </View>
              </PressableScale>
            </View>
          )}
        />
      </Screen>

      <CreateExerciseSheet key={createKey} visible={createOpen} onClose={() => setCreateOpen(false)} onCreated={onCreated} />
    </Modal>
  );
}

const useStyles = makeStyles(c => ({
  search: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    marginHorizontal: layout.screenPad, marginTop: space.sm, paddingLeft: space.md,
    minHeight: 52, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.panelHi,
  },
  searchInput: { ...type.body, flex: 1, color: c.text, minHeight: 48, paddingVertical: 0 },
  // flexShrink 0: otherwise the long list below squeezes the chip row and clips the chips
  filters: { flexGrow: 0, flexShrink: 0, marginTop: space.md },
  filtersContent: { paddingHorizontal: layout.screenPad, gap: space.sm },
  list: { paddingHorizontal: layout.screenPad, paddingTop: space.sm, paddingBottom: space.xxxl },
  sectionLabel: { marginTop: space.lg, marginBottom: space.xs },
  row: {
    minHeight: layout.row + space.sm, flexDirection: 'row', alignItems: 'center', gap: space.xs,
    paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: c.line,
  },
  rowText: { flex: 1, minHeight: minHit, justifyContent: 'center', gap: 2, paddingRight: space.xs },
  rowBtn: { width: minHit, height: minHit, alignItems: 'center', justifyContent: 'center' },
  footer: { gap: space.md, marginTop: space.lg },
  notice: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  retry: { minHeight: minHit, justifyContent: 'center', paddingHorizontal: space.sm },
  create: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: layout.row + space.lg,
    paddingHorizontal: space.lg, borderRadius: radius.lg, backgroundColor: c.panel,
  },
}));
