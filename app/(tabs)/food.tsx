/**
 * Food: log what you eat quickly and one-handed. Search, scan a barcode or snap
 * a photo; add a favorite or recent food again in one tap; see the day's
 * calories and macros against your targets, meal by meal. Any day of the past
 * year can be opened, filled in or copied from.
 */

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Keyboard, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { AddAgain } from '@/components/food/AddAgain';
import { CameraModal, type CameraMode } from '@/components/food/CameraModal';
import { DayPickerSheet, DayStrip, type PickerNotice } from '@/components/food/Days';
import { DaySummary } from '@/components/food/DaySummary';
import { EditEntrySheet } from '@/components/food/EditEntrySheet';
import { FoodDetailSheet } from '@/components/food/FoodDetailSheet';
import { LogTools } from '@/components/food/LogTools';
import { MealGroups } from '@/components/food/MealGroups';
import { SearchBar } from '@/components/food/SearchBar';
import { SearchPanel } from '@/components/food/SearchPanel';
import {
  keepGuestPick,
  loadFavorites,
  loadRecents,
  RECENTS_MAX,
  saveFavorites,
  saveRecents,
  takeGuestPick,
} from '@/components/food/storage';
import {
  dateKey,
  dayLabel,
  longDate,
  loggedAtFor,
  macrosFor,
  mealNow,
  ONE_SERVING,
  sameDay,
  startOfDay,
  timeText,
  toLogged,
  totalsOf,
  type FoodResult,
  type LoggedFood,
  type Macros,
  type MealType,
  type Portion,
} from '@/components/food/types';
import { useFoodSearch } from '@/components/food/useFoodSearch';
import { SaveToast, type ToastStatus } from '@/components/SaveToast';
import { IconButton, Panel } from '@/components/ui';
import { EmptyState, ErrorState, LoadingState, Screen, TabHeader } from '@/components/ui/Screen';
import { useUndoToast } from '@/components/ui/UndoToast';
import { useTabBarSpace } from '@/components/ui/useTabBarSpace';
import { requireAccount } from '@/lib/accountGate';
import { useAuth } from '@/lib/authContext';
import { deleteFoodLog, fetchFoodLogsForDate, insertFoodLog, updateFoodLog, type FoodLog } from '@/lib/database';
import { DEFAULT_TARGETS } from '@/lib/nutritionTargets';
import { refreshProgress, useProgress } from '@/lib/progressData';
import { onUIEvent } from '@/lib/uiEvents';
import { haptic, layout, makeStyles, space, spring } from '@/theme';

/** Time for a sheet or the camera to slide away before the next one opens. */
const SWAP_MS = 380;
const TOAST_MS = 2400;

const swapIn = FadeIn.springify().duration(spring.smooth.duration).dampingRatio(1);
const swapOut = FadeOut.duration(120);

interface DayData {
  key: string;
  status: 'ready' | 'error';
  entries: LoggedFood[];
}

type DayStatus = 'guest' | 'loading' | 'error' | 'ready';

export default function FoodScreen() {
  const s = useStyles();
  const tabBarSpace = useTabBarSpace();
  const { userId } = useAuth();
  const uid = userId ?? '';
  const showUndo = useUndoToast();

  // Personal targets (defaults until the profile has enough to calculate them)
  const { data: progress } = useProgress();
  const targets = progress?.targets ?? DEFAULT_TARGETS;
  useFocusEffect(useCallback(() => { void refreshProgress(userId); }, [userId]));

  // ── Which day ──────────────────────────────────────────────────────────────
  const [today, setToday] = useState(() => startOfDay(new Date()));
  const [selected, setSelected] = useState(today);
  // Keep "today" right when the app stays open past midnight
  useFocusEffect(useCallback(() => {
    const now = startOfDay(new Date());
    setToday(prev => (sameDay(prev, now) ? prev : now));
  }, []));
  const isToday = sameDay(selected, today);
  const rel = dayLabel(selected, today);

  // ── The day's log ──────────────────────────────────────────────────────────
  const key = `${uid}:${dateKey(selected)}`;
  const [day, setDay] = useState<DayData | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Deletes waiting out their undo window: hidden even if a reload still returns them
  const pendingDeletes = useRef(new Set<string>());

  useEffect(() => {
    if (!uid) return;
    let live = true;
    const k = `${uid}:${dateKey(selected)}`;
    fetchFoodLogsForDate(uid, selected)
      .then(logs => {
        if (!live) return;
        const kept = logs.filter(l => !l.id || !pendingDeletes.current.has(l.id));
        setDay({ key: k, status: 'ready', entries: kept.map(toLogged) });
      })
      .catch(() => { if (live) setDay({ key: k, status: 'error', entries: [] }); });
    return () => { live = false; };
  }, [uid, selected, loadAttempt]);

  const dayStatus: DayStatus = !uid ? 'guest' : !day || day.key !== key ? 'loading' : day.status;
  const entries = useMemo(() => (dayStatus === 'ready' && day ? day.entries : []), [dayStatus, day]);
  const totals = totalsOf(entries);

  const retryDay = useCallback(() => { setDay(null); setLoadAttempt(n => n + 1); }, []);

  /** Change the list for one day, only if that day is still the one loaded. */
  const patchDay = useCallback((k: string, fn: (list: LoggedFood[]) => LoggedFood[]) => {
    setDay(d => (d && d.key === k && d.status === 'ready' ? { ...d, entries: fn(d.entries) } : d));
  }, []);

  // ── Saving status ──────────────────────────────────────────────────────────
  const [toast, setToast] = useState<{ seq: number; status: ToastStatus; message?: string }>({ seq: 0, status: null });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flash = useCallback((status: Exclude<ToastStatus, null>, message?: string) => {
    clearTimeout(toastTimer.current);
    setToast(t => ({ seq: t.seq + 1, status, message }));
    if (status !== 'saving') toastTimer.current = setTimeout(() => setToast(t => ({ ...t, status: null })), TOAST_MS);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // ── Favorites and recents (per account, on this device) ────────────────────
  const [favorites, setFavorites] = useState<FoodResult[]>([]);
  const [recents, setRecents] = useState<FoodResult[]>([]);
  useEffect(() => {
    if (!uid) return;
    let live = true;
    void Promise.all([loadFavorites(uid), loadRecents(uid)]).then(([f, r]) => {
      if (live) { setFavorites(f); setRecents(r); }
    });
    return () => { live = false; };
  }, [uid]);
  // A guest has none; never show a previous account's lists
  const favs = uid ? favorites : [];
  const recentFoods = uid ? recents : [];

  const rememberRecent = useCallback((food: FoodResult, portion: Portion) => {
    if (!uid) return;
    setRecents(prev => {
      const next = [{ ...food, last: portion }, ...prev.filter(r => r.id !== food.id)].slice(0, RECENTS_MAX);
      saveRecents(uid, next);
      return next;
    });
  }, [uid]);

  // ── Search ─────────────────────────────────────────────────────────────────
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const searchY = useRef(0);
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  /** Set when search was opened from a meal's "Add food", so that meal is preselected. */
  const [targetMeal, setTargetMeal] = useState<MealType | null>(null);
  const search = useFoodSearch(query);
  const searching = searchFocused || query.length > 0;
  const quickMeal = targetMeal ?? mealNow();

  const focusSearch = useCallback((meal?: MealType) => {
    setTargetMeal(meal ?? null);
    scrollRef.current?.scrollTo({ y: searchY.current, animated: true });
    setTimeout(() => searchRef.current?.focus(), 150);
  }, []);
  // Today and the + menu send people here to search
  useEffect(() => onUIEvent('food:search', () => focusSearch()), [focusSearch]);

  const endSearch = useCallback(() => {
    setQuery('');
    setTargetMeal(null);
    searchRef.current?.blur();
    Keyboard.dismiss();
  }, []);

  const selectDay = useCallback((d: Date) => {
    setSelected(startOfDay(d));
    endSearch();
  }, [endSearch]);

  // ── Food sheet ─────────────────────────────────────────────────────────────
  const [detail, setDetail] = useState<{ food: FoodResult; meal: MealType } | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const openDetail = useCallback((food: FoodResult) => {
    Keyboard.dismiss();
    setDetail({ food, meal: targetMeal ?? mealNow() });
    setDetailOpen(true);
  }, [targetMeal]);

  /** Add a food to the day on screen. The list updates at once and rolls back if saving fails. */
  const logFood = useCallback((food: FoodResult, portion: Portion, meal: MealType, withUndo: boolean) => {
    const k = key;
    const when = loggedAtFor(selected, today);
    const m = macrosFor(food, portion);
    const local: LoggedFood = { key: `new-${food.id}-${when.getTime()}-${Math.random()}`, name: food.name, ...m, time: timeText(when), meal };
    const job: { dbId?: string; undone: boolean } = { undone: false };
    const mealName = meal.toLowerCase();

    patchDay(k, list => [...list, local]);
    rememberRecent(food, portion);
    if (!withUndo) flash('saving');

    insertFoodLog({
      user_id: uid, food_name: food.name,
      calories: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat,
      meal_type: meal, logged_at: when.toISOString(),
    })
      .then(saved => {
        if (job.undone) { if (saved.id) deleteFoodLog(saved.id).catch(() => {}); return; }
        job.dbId = saved.id;
        patchDay(k, list => list.map(e => (e.key === local.key ? { ...e, dbId: saved.id } : e)));
        if (!withUndo) flash('saved', `Added to ${mealName}`);
      })
      .catch(() => {
        patchDay(k, list => list.filter(e => e.key !== local.key));
        if (!job.undone) flash('error', `Couldn't add ${food.name}. Try again.`);
      });

    if (withUndo) {
      showUndo({
        message: `Added ${food.name} to ${mealName}`,
        onUndo: () => {
          job.undone = true;
          patchDay(k, list => list.filter(e => e.key !== local.key));
          const id = job.dbId;
          if (!id) return; // still saving: removed as soon as the save lands
          deleteFoodLog(id).catch(() => {
            patchDay(k, list => [...list, { ...local, dbId: id }]);
            flash('error', `Couldn't undo. ${food.name} is still logged.`);
          });
        },
      });
    }
  }, [key, selected, today, uid, patchDay, rememberRecent, flash, showUndo]);

  const addFromDetail = useCallback((food: FoodResult, portion: Portion, meal: MealType) => {
    setDetailOpen(false);
    if (!uid) {
      // Keep the food so it can be offered again once they have an account
      keepGuestPick({ food, portion, meal });
      requireAccount(uid, 'food', { afterModal: true });
      return;
    }
    endSearch();
    logFood(food, portion, meal, false);
  }, [uid, endSearch, logFood]);

  const addAgain = useCallback((food: FoodResult) => {
    const meal = targetMeal ?? mealNow();
    haptic('success');
    endSearch();
    logFood(food, food.last ?? ONE_SERVING, meal, true);
  }, [targetMeal, endSearch, logFood]);

  const toggleFavorite = useCallback((food: FoodResult) => {
    if (!uid) { setDetailOpen(false); requireAccount(uid, 'favorite', { afterModal: true }); return; }
    setFavorites(prev => {
      const next = prev.some(f => f.id === food.id) ? prev.filter(f => f.id !== food.id) : [food, ...prev];
      saveFavorites(uid, next);
      return next;
    });
  }, [uid]);

  // A guest who tried to add a food and has since signed up gets it back
  useFocusEffect(useCallback(() => {
    if (!uid) return;
    const pick = takeGuestPick();
    if (!pick) return;
    let shown = false;
    const t = setTimeout(() => {
      shown = true;
      setDetail({ food: { ...pick.food, last: pick.portion }, meal: pick.meal });
      setDetailOpen(true);
    }, SWAP_MS);
    return () => { clearTimeout(t); if (!shown) keepGuestPick(pick); };
  }, [uid]));

  // ── Edit and delete ────────────────────────────────────────────────────────
  const [editing, setEditing] = useState<LoggedFood | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const openEdit = useCallback((entry: LoggedFood) => { setEditing(entry); setEditOpen(true); }, []);

  const saveEdit = useCallback((entry: LoggedFood, values: Macros) => {
    setEditOpen(false);
    const id = entry.dbId;
    if (!id) return;
    const k = key;
    patchDay(k, list => list.map(e => (e.key === entry.key ? { ...e, ...values } : e)));
    flash('saving');
    updateFoodLog(id, { calories: values.kcal, protein: values.protein, carbs: values.carbs, fat: values.fat })
      .then(() => flash('saved'))
      .catch(() => {
        patchDay(k, list => list.map(e => (e.key === entry.key ? entry : e)));
        flash('error', "Couldn't save your changes. Try again.");
      });
  }, [key, patchDay, flash]);

  const deleteEntry = useCallback((entry: LoggedFood) => {
    setEditOpen(false);
    const id = entry.dbId;
    if (!id) return;
    const k = key;
    const index = entries.findIndex(e => e.key === entry.key);
    const putBack = () => patchDay(k, list => {
      if (list.some(e => e.key === entry.key)) return list;
      const next = [...list];
      next.splice(index < 0 ? next.length : Math.min(index, next.length), 0, entry);
      return next;
    });

    patchDay(k, list => list.filter(e => e.key !== entry.key));
    pendingDeletes.current.add(id);
    // The toast lives at the app root: let the sheet slide away first
    setTimeout(() => showUndo({
      message: `Deleted ${entry.name}`,
      onUndo: () => { pendingDeletes.current.delete(id); putBack(); },
      onCommit: async () => {
        try {
          await deleteFoodLog(id);
        } catch {
          putBack();
          flash('error', `Couldn't delete ${entry.name}. It's back in your log.`);
        } finally {
          pendingDeletes.current.delete(id);
        }
      },
    }), SWAP_MS);
  }, [key, entries, patchDay, flash, showUndo]);

  // ── Copy a meal from another day ───────────────────────────────────────────
  const [copyMeal, setCopyMeal] = useState<MealType | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyBusy, setCopyBusy] = useState<Date | null>(null);
  const [copyNotice, setCopyNotice] = useState<PickerNotice | null>(null);
  // Bumped when the sheet opens or closes, so a late answer from a closed sheet is ignored
  const copyRun = useRef(0);

  const openCopy = useCallback((meal: MealType) => {
    if (!requireAccount(uid, 'food')) return;
    copyRun.current += 1;
    setCopyMeal(meal);
    setCopyBusy(null);
    setCopyNotice(null);
    setCopyOpen(true);
  }, [uid]);

  const closeCopy = useCallback(() => {
    copyRun.current += 1;
    setCopyBusy(null);
    setCopyOpen(false);
  }, []);

  const pickCopyDay = useCallback(async (from: Date) => {
    if (!copyMeal) return;
    const run = copyRun.current;
    const meal = copyMeal;
    const mealName = meal.toLowerCase();
    const k = key;
    setCopyBusy(from);
    setCopyNotice(null);

    let logs: FoodLog[];
    try {
      logs = await fetchFoodLogsForDate(uid, from);
    } catch {
      if (run !== copyRun.current) return;
      setCopyBusy(null);
      setCopyNotice({ tone: 'danger', text: "Couldn't load that day. Check your connection, then try again." });
      return;
    }
    if (run !== copyRun.current) return;
    setCopyBusy(null);
    const items = logs.filter(l => l.meal_type === meal);
    if (!items.length) {
      setCopyNotice({ tone: 'muted', text: `Nothing was logged for ${mealName} on ${dayLabel(from, today)}. Pick another day.` });
      return;
    }

    closeCopy();
    flash('saving', `Copying ${items.length} ${items.length === 1 ? 'food' : 'foods'}…`);
    const at = new Date(selected);
    at.setHours(12, 0, 0, 0);
    const results = await Promise.allSettled(items.map(l => insertFoodLog({
      user_id: uid, food_name: l.food_name,
      calories: l.calories, protein: l.protein, carbs: l.carbs, fat: l.fat,
      meal_type: l.meal_type, logged_at: at.toISOString(),
    })));
    const saved = results.flatMap(r => (r.status === 'fulfilled' ? [toLogged(r.value)] : []));
    if (saved.length) patchDay(k, list => [...list, ...saved]);
    if (saved.length === items.length) flash('saved', `Copied ${saved.length} to ${mealName}`);
    else if (saved.length === 0) flash('error', "Couldn't copy. Check your connection, then try again.");
    else flash('error', `Copied ${saved.length} of ${items.length}. Check your connection.`);
  }, [copyMeal, key, uid, today, selected, closeCopy, flash, patchDay]);

  // ── History and camera ─────────────────────────────────────────────────────
  const [historyOpen, setHistoryOpen] = useState(false);
  const pickHistoryDay = useCallback((d: Date) => { setHistoryOpen(false); selectDay(d); }, [selectDay]);

  const [cameraMode, setCameraMode] = useState<CameraMode>(null);
  const openBarcode = useCallback(() => { Keyboard.dismiss(); setCameraMode('barcode'); }, []);
  const openPhoto = useCallback(() => {
    if (requireAccount(uid, 'scan')) { Keyboard.dismiss(); setCameraMode('photo'); }
  }, [uid]);
  const onCameraResult = useCallback((food: FoodResult) => {
    setCameraMode(null);
    setTimeout(() => openDetail(food), SWAP_MS);
  }, [openDetail]);
  const onSearchInstead = useCallback(() => {
    setCameraMode(null);
    setTimeout(() => focusSearch(), SWAP_MS);
  }, [focusSearch]);

  // ── Layout ─────────────────────────────────────────────────────────────────
  const shortDate = selected.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const headerLabel = rel === 'Today' || rel === 'Yesterday' ? `${rel} · ${shortDate}` : longDate(selected);
  const searchContext = [targetMeal?.toLowerCase(), isToday ? null : rel].filter(Boolean).join(' · ');

  let dayBody: ReactNode;
  if (dayStatus === 'loading') {
    dayBody = <Panel><LoadingState label="Loading your meals…" /></Panel>;
  } else if (dayStatus === 'error') {
    dayBody = (
      <Panel>
        <ErrorState title={isToday ? "Couldn't load today's meals" : "Couldn't load this day's meals"} onRetry={retryDay} />
      </Panel>
    );
  } else {
    dayBody = (
      <>
        <DaySummary totals={totals} targets={targets} isToday={isToday} />
        <AddAgain
          favorites={favs}
          recents={recentFoods}
          meal={quickMeal}
          onOpen={openDetail}
          onAdd={addAgain}
          favoritesMax={3}
          recentsMax={4}
        />
        {dayStatus === 'guest' ? (
          <Panel>
            <EmptyState
              icon="restaurant-outline"
              title="Log meals with a free account"
              body="Search and barcode lookups work without one. An account keeps your meals and targets."
              actionLabel="Create a free account"
              onAction={() => requireAccount(uid, 'food')}
            />
          </Panel>
        ) : (
          <MealGroups entries={entries} onEdit={openEdit} onAdd={focusSearch} onCopy={openCopy} />
        )}
      </>
    );
  }

  return (
    <Screen>
      <TabHeader
        title="Food"
        label={headerLabel}
        right={<IconButton icon="calendar-outline" label="Pick a day from your food history" onPress={() => setHistoryOpen(true)} />}
      />

      <View style={s.flex}>
        <ScrollView
          ref={scrollRef}
          style={s.flex}
          contentContainerStyle={[s.content, { paddingBottom: space.xxxl + tabBarSpace }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <DayStrip today={today} selected={selected} onSelect={selectDay} />

          <View onLayout={e => { searchY.current = Math.max(0, e.nativeEvent.layout.y - space.sm); }}>
            <SearchBar
              inputRef={searchRef}
              value={query}
              onChangeText={setQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => {
                setSearchFocused(false);
                // Leaving an empty search drops the meal it was opened for
                if (!query) setTargetMeal(null);
              }}
              active={searching}
              loading={search.status === 'loading'}
              onCancel={endSearch}
            />
          </View>

          {searching ? (
            <Animated.View key="search" entering={swapIn} exiting={swapOut}>
              <SearchPanel
                query={query}
                status={search.status}
                results={search.results}
                error={search.error}
                onRetry={search.retry}
                onOpen={openDetail}
                onAddAgain={addAgain}
                onBarcode={openBarcode}
                favorites={favs}
                recents={recentFoods}
                meal={quickMeal}
                context={searchContext ? `Adding to ${searchContext}` : undefined}
              />
            </Animated.View>
          ) : (
            <Animated.View key="day" entering={swapIn} exiting={swapOut} style={s.section}>
              <LogTools onBarcode={openBarcode} onPhoto={openPhoto} />
              {dayBody}
            </Animated.View>
          )}
        </ScrollView>

        <View pointerEvents="none" style={s.toastDock}>
          <SaveToast key={toast.seq} status={toast.status} message={toast.message} />
        </View>
      </View>

      <FoodDetailSheet
        food={detail?.food ?? null}
        visible={detailOpen}
        initialMeal={detail?.meal ?? quickMeal}
        dayNote={isToday ? undefined : `Adds to ${longDate(selected)}, timed at noon.`}
        guest={!uid}
        isFavorite={!!detail && favs.some(f => f.id === detail.food.id)}
        onToggleFavorite={toggleFavorite}
        onAdd={addFromDetail}
        onClose={() => setDetailOpen(false)}
      />

      <EditEntrySheet
        entry={editing}
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        onSave={saveEdit}
        onDelete={deleteEntry}
      />

      <DayPickerSheet
        visible={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Food history"
        intro="Pick a day to see or fill in its meals."
        today={today}
        current={selected}
        onPick={pickHistoryDay}
      />

      <DayPickerSheet
        visible={copyOpen}
        onClose={closeCopy}
        title={`Copy ${copyMeal?.toLowerCase() ?? 'a meal'}`}
        intro={`Pick a day to copy ${copyMeal?.toLowerCase() ?? 'the meal'} from. Its foods are added to ${isToday ? 'today' : longDate(selected)}.`}
        today={today}
        disabled={selected}
        busy={copyBusy}
        notice={copyNotice}
        onPick={pickCopyDay}
      />

      <CameraModal
        mode={cameraMode}
        guest={!uid}
        onClose={() => setCameraMode(null)}
        onResult={onCameraResult}
        onSearchInstead={onSearchInstead}
      />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  content: { paddingHorizontal: layout.screenPad, paddingBottom: space.xxxl, gap: space.md },
  section: { gap: space.md },
  toastDock: { position: 'absolute', top: space.sm, left: 0, right: 0, alignItems: 'center' },
}));
