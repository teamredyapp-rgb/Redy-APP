import { DONE_BAR_ID, KeyboardDoneBar } from '@/components/KeyboardDoneBar';
import { useFocusEffect } from 'expo-router';
import { DEFAULT_TARGETS } from '@/lib/nutritionTargets';
import { refreshProgress, useProgress } from '@/lib/progressData';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { AppBackground } from '@/components/AppBackground';
import { SaveToast, ToastStatus } from '@/components/SaveToast';
import {
  FoodLog,
  insertFoodLog, updateFoodLog, deleteFoodLog,
  fetchFoodLogsForDate,
} from '@/lib/database';
import { useAuth } from '@/lib/authContext';
import { requireAccount } from '@/lib/accountGate';
import { onUIEvent } from '@/lib/uiEvents';
import { identifyFoodFromImage } from '@/lib/claude';
import { CameraView, useCameraPermissions, BarcodeScanningResult } from 'expo-camera';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

// ─── Types ────────────────────────────────────────────────────────────────────

interface FoodResult {
  id:                string;
  name:              string;
  brand:             string;
  kcalPerServing:    number;
  proteinPerServing: number;
  carbsPerServing:   number;
  fatPerServing:     number;
  serving:           string;
  servingGrams:      number;
  imageUrl:          string;
}

type MealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';

interface LoggedMeal {
  id:      string;
  dbId?:   string;   // actual Supabase row UUID (set after DB insert)
  name:    string;
  brand:   string;
  kcal:    number;
  protein: number;
  carbs:   number;
  fat:     number;
  time:    string;
  meal:    MealType;
}

// ─── Constants ────────────────────────────────────────────────────────────────


const MEAL_COLOR: Record<MealType, string> = {
  Breakfast: '#ff9500',
  Lunch:     '#4a90e2',
  Dinner:    '#c084fc',
  Snack:     '#3ecf8e',
};
const MEAL_ORDER: MealType[] = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];

// ─── AsyncStorage helpers ─────────────────────────────────────────────────────

const FAVORITES_KEY = 'redy_food_favorites';
const RECENTS_KEY   = 'redy_recent_foods';

// Stored per account so people sharing a phone keep separate lists.
// Lists saved before this change (one shared key) move to the first account that loads them.
async function loadPerUser(key: string, uid: string): Promise<FoodResult[]> {
  const own = await AsyncStorage.getItem(`${key}_${uid}`);
  if (own) return JSON.parse(own);
  const legacy = await AsyncStorage.getItem(key);
  if (!legacy) return [];
  await AsyncStorage.setItem(`${key}_${uid}`, legacy);
  await AsyncStorage.removeItem(key);
  return JSON.parse(legacy);
}

async function loadFavorites(uid: string): Promise<FoodResult[]> {
  try { return await loadPerUser(FAVORITES_KEY, uid); }
  catch { return []; }
}
async function saveFavorites(uid: string, v: FoodResult[]): Promise<void> {
  await AsyncStorage.setItem(`${FAVORITES_KEY}_${uid}`, JSON.stringify(v));
}
async function loadRecents(uid: string): Promise<FoodResult[]> {
  try { return await loadPerUser(RECENTS_KEY, uid); }
  catch { return []; }
}
async function saveRecents(uid: string, v: FoodResult[]): Promise<void> {
  await AsyncStorage.setItem(`${RECENTS_KEY}_${uid}`, JSON.stringify(v));
}

// ─── Open Food Facts API ──────────────────────────────────────────────────────

const OFF_BASE =
  'https://world.openfoodfacts.org/cgi/search.pl' +
  '?json=1&page_size=20' +
  '&fields=code,product_name,brands,nutriments,serving_size,serving_quantity,image_url';

function parseProduct(p: any): FoodResult {
  const n  = p.nutriments ?? {};
  const sg = parseFloat(p.serving_quantity) || 100;
  const kcalServing    = n['energy-kcal_serving'] ?? (n['energy-kcal_100g']   ?? 0) * sg / 100;
  const proteinServing = n.proteins_serving       ?? (n.proteins_100g         ?? 0) * sg / 100;
  const carbsServing   = n.carbohydrates_serving  ?? (n.carbohydrates_100g    ?? 0) * sg / 100;
  const fatServing     = n.fat_serving            ?? (n.fat_100g              ?? 0) * sg / 100;
  return {
    id:                p.code ?? String(Math.random()),
    name:              (p.product_name ?? '').trim() || 'Unknown',
    brand:             p.brands?.split(',')[0]?.trim() ?? '',
    kcalPerServing:    Math.round(kcalServing),
    proteinPerServing: Math.round(proteinServing * 10) / 10,
    carbsPerServing:   Math.round(carbsServing   * 10) / 10,
    fatPerServing:     Math.round(fatServing      * 10) / 10,
    serving:           p.serving_size ?? `${sg} g`,
    servingGrams:      sg,
    imageUrl:          p.image_url ?? '',
  };
}

// ─── Search cache (LRU, max 10 entries) ──────────────────────────────────────

const CACHE_MAX = 10;
const searchCache = new Map<string, FoodResult[]>();

function cacheGet(key: string): FoodResult[] | undefined {
  if (!searchCache.has(key)) return undefined;
  const val = searchCache.get(key)!;
  searchCache.delete(key);
  searchCache.set(key, val);
  return val;
}

function cacheSet(key: string, val: FoodResult[]) {
  if (searchCache.has(key)) searchCache.delete(key);
  if (searchCache.size >= CACHE_MAX) searchCache.delete(searchCache.keys().next().value!);
  searchCache.set(key, val);
}

const TIMEOUT_MS = 8000;

async function searchFood(query: string, attempt = 0): Promise<FoodResult[]> {
  const cached = cacheGet(query);
  if (cached) return cached;
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res  = await fetch(`${OFF_BASE}&search_terms=${encodeURIComponent(query)}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const results = (data.products ?? []).filter((p: any) => (p.product_name ?? '').trim()).map(parseProduct);
    cacheSet(query, results);
    return results;
  } catch (err) {
    if (attempt < 2) { await new Promise(r => setTimeout(r, 700)); return searchFood(query, attempt + 1); }
    throw err;
  } finally { clearTimeout(tid); }
}

// ─── Date helpers ─────────────────────────────────────────────────────────────

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() &&
         a.getMonth()    === b.getMonth() &&
         a.getDate()     === b.getDate();
}

function dateLabel(d: Date): string {
  const today = new Date();
  if (isSameDay(d, today)) return 'Today';
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  if (isSameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}



// ─── Macro Bar ────────────────────────────────────────────────────────────────

function MacroBar({ label, logged, target, color }: {
  label: string; logged: number; target: number; color: string;
}) {
  const pct = Math.min(logged / target, 1);
  return (
    <View style={mbS.wrap}>
      <View style={mbS.top}>
        <Text style={mbS.label}>{label}</Text>
        <Text style={[mbS.val, { color }]}>{logged}<Text style={mbS.unit}>g</Text></Text>
      </View>
      <View style={mbS.track}>
        <View style={[mbS.fill, { width: `${pct * 100}%` as any, backgroundColor: color }]} />
      </View>
      <Text style={mbS.target}>/ {target}g</Text>
    </View>
  );
}

const mbS = StyleSheet.create({
  wrap:   { flex: 1 },
  top:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
  label:  { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 0.6 },
  val:    { fontSize: 15, fontWeight: '800' },
  unit:   { fontSize: 10, fontWeight: '600' },
  track:  { height: 4, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden', marginBottom: 4 },
  fill:   { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 2 },
  target: { fontSize: 10, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
});

// ─── Skeleton shimmer ─────────────────────────────────────────────────────────

function SkeletonRow() {
  const op = useSharedValue(0.3);
  useEffect(() => {
    op.value = withRepeat(
      withSequence(
        withTiming(1,   { duration: 700, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.3, { duration: 700, easing: Easing.inOut(Easing.sin) }),
      ),
      -1, false,
    );
  }, []);
  const animStyle = useAnimatedStyle(() => ({ opacity: op.value }));
  return (
    <Animated.View style={[skS.row, animStyle]}>
      <View style={skS.thumb} />
      <View style={skS.lines}>
        <View style={skS.lineWide} />
        <View style={skS.lineNarrow} />
        <View style={skS.lineThin} />
      </View>
      <View style={skS.right}><View style={skS.kcalBlock} /></View>
    </Animated.View>
  );
}

const SHIMMER = 'rgba(255,255,255,0.09)';
const skS = StyleSheet.create({
  row:       { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13,
               borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)' },
  thumb:     { width: 48, height: 48, borderRadius: 12, backgroundColor: SHIMMER, flexShrink: 0 },
  lines:     { flex: 1, gap: 7 },
  lineWide:  { height: 12, borderRadius: 6, backgroundColor: SHIMMER, width: '72%' },
  lineNarrow:{ height: 9,  borderRadius: 5, backgroundColor: SHIMMER, width: '48%' },
  lineThin:  { height: 7,  borderRadius: 4, backgroundColor: SHIMMER, width: '60%' },
  right:     { alignItems: 'flex-end', flexShrink: 0 },
  kcalBlock: { width: 36, height: 20, borderRadius: 6, backgroundColor: SHIMMER },
});

function SearchSkeleton() {
  return <>{Array.from({ length: 5 }, (_, i) => <SkeletonRow key={i} />)}</>;
}

// ─── Food Thumbnail ───────────────────────────────────────────────────────────

function FoodThumb({ uri }: { uri: string }) {
  const [err, setErr] = useState(false);
  if (!uri || err) {
    return (
      <View style={thS.box}>
        <Ionicons name="nutrition-outline" size={18} color="#ff9500" />
      </View>
    );
  }
  return <Image source={{ uri }} style={thS.img} onError={() => setErr(true)} resizeMode="cover" />;
}

const thS = StyleSheet.create({
  box: { width: 48, height: 48, borderRadius: 12, backgroundColor: 'rgba(255,149,0,0.14)',
         alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  img: { width: 48, height: 48, borderRadius: 12, flexShrink: 0, backgroundColor: 'rgba(255,255,255,0.06)' },
});

// ─── Food Result Row ──────────────────────────────────────────────────────────

function FoodResultRow({ item, onTap }: { item: FoodResult; onTap: (item: FoodResult) => void }) {
  return (
    <Pressable
      style={({ pressed }) => [frS.row, pressed && { opacity: 0.75 }]}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onTap(item); }}
    >
      <FoodThumb uri={item.imageUrl} />
      <View style={frS.info}>
        <Text style={frS.name} numberOfLines={1}>{item.name}</Text>
        <Text style={frS.brand} numberOfLines={1}>{item.brand ? `${item.brand} · ` : ''}{item.serving}</Text>
        <View style={frS.macroRow}>
          <Text style={frS.mi}>P <Text style={frS.mv}>{item.proteinPerServing}g</Text></Text>
          <Text style={frS.mi}>C <Text style={frS.mv}>{item.carbsPerServing}g</Text></Text>
          <Text style={frS.mi}>F <Text style={frS.mv}>{item.fatPerServing}g</Text></Text>
        </View>
      </View>
      <View style={frS.right}>
        <Text style={frS.kcal}>{item.kcalPerServing}</Text>
        <Text style={frS.kcalUnit}>cal</Text>
      </View>
      <View style={frS.chevron}>
        <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.25)" />
      </View>
    </Pressable>
  );
}

const frS = StyleSheet.create({
  row:     { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12,
             borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)' },
  info:    { flex: 1, gap: 3 },
  name:    { fontSize: 14, fontWeight: '700', color: '#ffffff' },
  brand:   { fontSize: 11, color: 'rgba(255,255,255,0.50)' },
  macroRow:{ flexDirection: 'row', gap: 10, marginTop: 1 },
  mi:      { fontSize: 11, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
  mv:      { color: 'rgba(255,255,255,0.55)' },
  right:   { alignItems: 'flex-end', gap: 1, flexShrink: 0 },
  kcal:    { fontSize: 17, fontWeight: '800', color: '#ff9500' },
  kcalUnit:{ fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.50)' },
  chevron: { width: 24, alignItems: 'center' },
});

// ─── Search Suggestions ───────────────────────────────────────────────────────

function SearchSuggestions({ favorites, recents, onTap }: {
  favorites: FoodResult[];
  recents:   FoodResult[];
  onTap:     (item: FoodResult) => void;
}) {
  if (!favorites.length && !recents.length) {
    return (
      <View style={sgS.empty}>
        <Ionicons name="search-outline" size={28} color="rgba(255,255,255,0.14)" />
        <Text style={sgS.emptyText}>Search the food database above</Text>
      </View>
    );
  }
  return (
    <View>
      {favorites.length > 0 && (
        <>
          <View style={sgS.sectionRow}>
            <Ionicons name="star" size={12} color="#ff9500" />
            <Text style={sgS.sectionLabel}>FAVORITES</Text>
          </View>
          {favorites.map(item => (
            <Pressable
              key={`fav-${item.id}`}
              style={({ pressed }) => [sgS.row, pressed && { opacity: 0.72 }]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onTap(item); }}
            >
              <FoodThumb uri={item.imageUrl} />
              <View style={sgS.info}>
                <Text style={sgS.name} numberOfLines={1}>{item.name}</Text>
                <Text style={sgS.sub} numberOfLines={1}>{item.brand || item.serving}</Text>
              </View>
              <Text style={sgS.cal}>{item.kcalPerServing} cal</Text>
            </Pressable>
          ))}
        </>
      )}
      {recents.length > 0 && (
        <>
          <View style={sgS.sectionRow}>
            <Ionicons name="time-outline" size={12} color="rgba(255,255,255,0.35)" />
            <Text style={sgS.sectionLabel}>RECENT</Text>
          </View>
          {recents.map(item => (
            <Pressable
              key={`rec-${item.id}`}
              style={({ pressed }) => [sgS.row, pressed && { opacity: 0.72 }]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onTap(item); }}
            >
              <FoodThumb uri={item.imageUrl} />
              <View style={sgS.info}>
                <Text style={sgS.name} numberOfLines={1}>{item.name}</Text>
                <Text style={sgS.sub} numberOfLines={1}>{item.brand || item.serving}</Text>
              </View>
              <Text style={sgS.cal}>{item.kcalPerServing} cal</Text>
            </Pressable>
          ))}
        </>
      )}
    </View>
  );
}

const sgS = StyleSheet.create({
  sectionRow:   { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10,
                  borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)' },
  sectionLabel: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.4 },
  row:          { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10,
                  borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.06)' },
  info:         { flex: 1, gap: 3 },
  name:         { fontSize: 14, fontWeight: '700', color: '#ffffff' },
  sub:          { fontSize: 11, color: 'rgba(255,255,255,0.50)' },
  cal:          { fontSize: 14, fontWeight: '800', color: '#ff9500' },
  empty:        { alignItems: 'center', paddingVertical: 32, gap: 10 },
  emptyText:    { fontSize: 13, color: 'rgba(255,255,255,0.50)', textAlign: 'center' },
});

// ─── Food Detail Bottom Sheet ─────────────────────────────────────────────────

type FoodUnit = 'serving' | 'g' | 'oz' | 'cup' | 'tbsp' | 'tsp' | 'ml';

const UNIT_TO_GRAMS: Record<FoodUnit, number> = {
  serving: 0, g: 1, oz: 28.35, cup: 240, tbsp: 15, tsp: 5, ml: 1,
};

const UNIT_INCREMENT: Record<FoodUnit, number> = {
  serving: 0.25, g: 25, oz: 0.5, cup: 0.25, tbsp: 1, tsp: 1, ml: 25,
};

const UNIT_DEFAULT: Record<FoodUnit, number> = {
  serving: 1, g: 100, oz: 2, cup: 1, tbsp: 2, tsp: 3, ml: 100,
};

const FOOD_UNITS: FoodUnit[] = ['serving', 'g', 'oz', 'cup', 'tbsp', 'tsp', 'ml'];

function FoodDetailSheet({ item, visible, onClose, onAdd, isFavorited, onToggleFavorite }: {
  item:              FoodResult | null;
  visible:           boolean;
  onClose:           () => void;
  onAdd:             (item: FoodResult, portions: number, meal: MealType) => void;
  isFavorited:       boolean;
  onToggleFavorite:  (item: FoodResult) => void;
}) {
  const [portions,     setPortions]     = useState(1);
  const [portionText,  setPortionText]  = useState('1');
  const [selectedUnit, setSelectedUnit] = useState<FoodUnit>('serving');
  const [selectedMeal, setSelectedMeal] = useState<MealType>('Lunch');
  const [mounted,      setMounted]      = useState(false);

  const ty = useSharedValue(600);
  const op = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      const def = UNIT_DEFAULT['serving'];
      setMounted(true);
      setPortions(def);
      setPortionText(String(def));
      setSelectedUnit('serving');
    }
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 220 });
    } else {
      ty.value = withTiming(600, { duration: 280, easing: Easing.in(Easing.cubic) });
      op.value = withTiming(0, { duration: 260 });
      const t = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  if (!mounted || !item) return null;
  const food = item;

  const unitGrams  = selectedUnit === 'serving' ? food.servingGrams : UNIT_TO_GRAMS[selectedUnit];
  const totalGrams = portions * unitGrams;
  const scale      = food.servingGrams > 0 ? totalGrams / food.servingGrams : portions;

  const adjKcal    = Math.round(food.kcalPerServing    * scale);
  const adjProtein = Math.round(food.proteinPerServing * scale * 10) / 10;
  const adjCarbs   = Math.round(food.carbsPerServing   * scale * 10) / 10;
  const adjFat     = Math.round(food.fatPerServing     * scale * 10) / 10;
  const adjGrams   = Math.round(totalGrams);

  function handlePortionText(text: string) {
    setPortionText(text);
    const num = parseFloat(text);
    if (!isNaN(num) && num > 0) setPortions(num);
  }

  function increment() {
    const step    = UNIT_INCREMENT[selectedUnit];
    const current = parseFloat(portionText) || UNIT_DEFAULT[selectedUnit];
    const next    = Math.round((current + step) * 1000) / 1000;
    setPortions(next);
    setPortionText(String(next));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function decrement() {
    const step    = UNIT_INCREMENT[selectedUnit];
    const current = parseFloat(portionText) || UNIT_DEFAULT[selectedUnit];
    const next    = Math.max(step, Math.round((current - step) * 1000) / 1000);
    setPortions(next);
    setPortionText(String(next));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  function handleUnitChange(u: FoodUnit) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const def = UNIT_DEFAULT[u];
    setPortions(def);
    setPortionText(String(def));
    setSelectedUnit(u);
  }

  function handleAdd() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onAdd(food, scale, selectedMeal);
  }

  const canDec = (parseFloat(portionText) || 0) > UNIT_INCREMENT[selectedUnit];

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <KeyboardDoneBar />
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[dsS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>

        <Animated.View style={[dsS.sheet, sheetStyle]}>
          <View style={dsS.handle} />

          <View style={dsS.headerRow}>
            <FoodThumb uri={food.imageUrl} />
            <View style={dsS.headerInfo}>
              <Text style={dsS.headerName} numberOfLines={2}>{food.name}</Text>
              {food.brand ? <Text style={dsS.headerBrand}>{food.brand}</Text> : null}
            </View>
            <Pressable
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onToggleFavorite(food); }}
              style={dsS.starBtn}
            >
              <Ionicons
                name={isFavorited ? 'star' : 'star-outline'}
                size={20}
                color={isFavorited ? '#ff9500' : 'rgba(255,255,255,0.30)'}
              />
            </Pressable>
            <Pressable onPress={onClose} style={dsS.closeBtn}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.45)" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

            <View style={dsS.sectionLabel}>
              <Text style={dsS.sectionText}>SERVING SIZE</Text>
            </View>
            <View style={dsS.servingCard}>
              <Pressable
                style={[dsS.stepBtn, !canDec && dsS.stepBtnDisabled]}
                onPress={decrement}
              >
                <Ionicons name="remove" size={20} color={canDec ? '#ff9500' : 'rgba(255,255,255,0.18)'} />
              </Pressable>
              <View style={dsS.servingCenter}>
                <View style={dsS.portionRow}>
                  <TextInput
                    style={dsS.servingPortions}
                    value={portionText}
                    onChangeText={handlePortionText}
                    keyboardType="decimal-pad"
                    inputAccessoryViewID={DONE_BAR_ID}
                    selectTextOnFocus
                    selectionColor="#ff9500"
                  />
                  <Text style={dsS.servingUnitInline}>{selectedUnit}</Text>
                </View>
                {selectedUnit === 'serving' && <Text style={dsS.servingLabel}>{food.serving}</Text>}
                <Text style={dsS.servingGrams}>{adjGrams} g total</Text>
              </View>
              <Pressable style={dsS.stepBtn} onPress={increment}>
                <Ionicons name="add" size={20} color="#ff9500" />
              </Pressable>
            </View>

            <ScrollView
              horizontal showsHorizontalScrollIndicator={false}
              style={dsS.unitRow} contentContainerStyle={dsS.unitRowContent}
            >
              {FOOD_UNITS.map(u => {
                const active = selectedUnit === u;
                return (
                  <Pressable
                    key={u}
                    style={[dsS.unitPill, active && dsS.unitPillActive]}
                    onPress={() => handleUnitChange(u)}
                  >
                    <Text style={[dsS.unitPillText, active && dsS.unitPillTextActive]}>{u}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={dsS.sectionLabel}>
              <Text style={dsS.sectionText}>NUTRITION</Text>
            </View>
            <View style={dsS.macroCard}>
              <View style={dsS.kcalRow}>
                <Text style={dsS.kcalNum}>{adjKcal}</Text>
                <Text style={dsS.kcalUnit}>cal</Text>
              </View>
              <View style={dsS.macroBars}>
                {([
                  { label: 'PROTEIN', val: adjProtein, color: '#4a90e2' },
                  { label: 'CARBS',   val: adjCarbs,   color: '#ff9500' },
                  { label: 'FAT',     val: adjFat,     color: '#c084fc' },
                ] as const).map(({ label, val, color }) => (
                  <View key={label} style={dsS.macroItem}>
                    <Text style={[dsS.macroVal, { color }]}>{val}g</Text>
                    <Text style={dsS.macroLabel}>{label}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={dsS.sectionLabel}>
              <Text style={dsS.sectionText}>ADD TO MEAL</Text>
            </View>
            <View style={dsS.mealGrid}>
              {MEAL_ORDER.map(m => {
                const active = selectedMeal === m;
                const color  = MEAL_COLOR[m];
                return (
                  <Pressable
                    key={m}
                    style={[
                      dsS.mealBtn,
                      active
                        ? { backgroundColor: color + '28', borderColor: color + '70' }
                        : { backgroundColor: 'rgba(0,0,0,0.40)', borderColor: 'rgba(255,255,255,0.12)' },
                    ]}
                    onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSelectedMeal(m); }}
                  >
                    <Text style={[dsS.mealBtnText, { color: active ? color : 'rgba(255,255,255,0.45)' }]}>{m}</Text>
                    {active && <View style={[dsS.mealActiveDot, { backgroundColor: color }]} />}
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              style={({ pressed }) => [dsS.addBtn, pressed && { opacity: 0.80 }]}
              onPress={handleAdd}
            >
              <LinearGradient
                colors={[MEAL_COLOR[selectedMeal] + 'cc', MEAL_COLOR[selectedMeal] + '99']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons name="add-circle-outline" size={20} color="#ffffff" />
              <Text style={dsS.addBtnText}>Add to {selectedMeal}</Text>
              <Text style={dsS.addBtnKcal}>{adjKcal} cal</Text>
            </Pressable>

          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const dsS = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.60)' },
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(4,8,20,0.97)',
    borderTopLeftRadius: 26, borderTopRightRadius: 26,
    borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 20, paddingBottom: 52,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.7, shadowRadius: 28,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignSelf: 'center', marginTop: 12, marginBottom: 4,
  },
  headerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)', marginBottom: 4,
  },
  headerInfo:  { flex: 1 },
  headerName:  { fontSize: 17, fontWeight: '800', color: '#ffffff', lineHeight: 22 },
  headerBrand: { fontSize: 12, color: 'rgba(255,255,255,0.60)', marginTop: 2 },
  starBtn: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },
  closeBtn: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },

  sectionLabel: { marginTop: 20, marginBottom: 10 },
  sectionText:  { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.5 },

  servingCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 4, paddingHorizontal: 6,
  },
  stepBtn: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,149,0,0.10)',
  },
  stepBtnDisabled: { backgroundColor: 'transparent' },
  servingCenter:   { flex: 1, alignItems: 'center', gap: 2 },
  portionRow:      { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  servingPortions: { fontSize: 28, fontWeight: '900', color: '#ff9500',
                     minWidth: 60, textAlign: 'center' },
  servingUnitInline: { fontSize: 16, fontWeight: '600', color: 'rgba(255,149,0,0.70)' },
  servingLabel:    { fontSize: 13, color: 'rgba(255,255,255,0.55)', fontWeight: '600' },
  servingGrams:    { fontSize: 11, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  unitRow:        { marginTop: 10 },
  unitRowContent: { gap: 6, paddingHorizontal: 2 },
  unitPill: {
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 20, borderWidth: 1,
    backgroundColor: 'rgba(0,0,0,0.30)', borderColor: 'rgba(255,255,255,0.12)',
  },
  unitPillActive:     { backgroundColor: 'rgba(255,149,0,0.18)', borderColor: 'rgba(255,149,0,0.55)' },
  unitPillText:       { fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.60)' },
  unitPillTextActive: { color: '#ff9500' },

  macroCard: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 18, paddingHorizontal: 20, gap: 16,
  },
  kcalRow:   { flexDirection: 'row', alignItems: 'baseline', gap: 6, justifyContent: 'center' },
  kcalNum:   { fontSize: 46, fontWeight: '900', color: '#ffffff' },
  kcalUnit:  { fontSize: 16, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
  macroBars: { flexDirection: 'row', justifyContent: 'space-around' },
  macroItem: { alignItems: 'center', gap: 3 },
  macroVal:  { fontSize: 20, fontWeight: '800' },
  macroLabel:{ fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 0.8 },

  mealGrid:      { flexDirection: 'row', gap: 8 },
  mealBtn:       { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, borderWidth: 1, gap: 4 },
  mealBtnText:   { fontSize: 12, fontWeight: '700' },
  mealActiveDot: { width: 5, height: 5, borderRadius: 2.5 },

  addBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    borderRadius: 16, paddingVertical: 16, marginTop: 20,
    overflow: 'hidden',
    shadowColor: '#ff9500', shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35, shadowRadius: 12,
  },
  addBtnText: { fontSize: 16, fontWeight: '800', color: '#ffffff', flex: 1 },
  addBtnKcal: { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.70)' },
});

// ─── Edit Log Sheet ───────────────────────────────────────────────────────────

function EditLogSheet({ item, visible, onClose, onSave, onDelete }: {
  item:     LoggedMeal | null;
  visible:  boolean;
  onClose:  () => void;
  onSave:   (id: string, updates: { kcal: number; protein: number; carbs: number; fat: number }) => void;
  onDelete: (id: string) => void;
}) {
  const [kcalText,    setKcalText]    = useState('');
  const [proteinText, setProteinText] = useState('');
  const [carbsText,   setCarbsText]   = useState('');
  const [fatText,     setFatText]     = useState('');
  const [mounted,     setMounted]     = useState(false);

  const ty = useSharedValue(600);
  const op = useSharedValue(0);

  useEffect(() => {
    if (visible && item) {
      setMounted(true);
      setKcalText(String(item.kcal));
      setProteinText(String(item.protein));
      setCarbsText(String(item.carbs));
      setFatText(String(item.fat));
    }
  }, [visible, item]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 220 });
    } else {
      ty.value = withTiming(600, { duration: 280, easing: Easing.in(Easing.cubic) });
      op.value = withTiming(0, { duration: 260 });
      const t = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  if (!mounted || !item) return null;

  const editId = item.dbId ?? item.id;

  function handleSave() {
    const kcal    = parseInt(kcalText,    10) || 0;
    const protein = parseFloat(proteinText)   || 0;
    const carbs   = parseFloat(carbsText)     || 0;
    const fat     = parseFloat(fatText)       || 0;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSave(editId, { kcal, protein, carbs, fat });
  }

  function handleDelete() {
    Alert.alert(
      'Delete Entry',
      `Remove "${item?.name ?? 'this entry'}" from your log?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); onDelete(editId); },
        },
      ],
    );
  }

  const color = MEAL_COLOR[item.meal];

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <KeyboardDoneBar />
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[dsS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>

        <Animated.View style={[dsS.sheet, sheetStyle]}>
          <View style={dsS.handle} />

          <View style={dsS.headerRow}>
            <View style={[edS.mealDot, { backgroundColor: color }]} />
            <View style={dsS.headerInfo}>
              <Text style={dsS.headerName} numberOfLines={1}>{item.name}</Text>
              <Text style={dsS.headerBrand}>{item.meal} · {item.time}</Text>
            </View>
            <Pressable onPress={onClose} style={dsS.closeBtn}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.45)" />
            </Pressable>
          </View>

          <View style={edS.sectionLabel}>
            <Text style={edS.sectionText}>EDIT NUTRITION</Text>
          </View>

          <View style={edS.fields}>
            {([
              { label: 'Calories',  value: kcalText,    set: setKcalText,    color: '#ff9500', unit: 'cal' },
              { label: 'Protein',   value: proteinText,  set: setProteinText, color: '#4a90e2', unit: 'g'   },
              { label: 'Carbs',     value: carbsText,    set: setCarbsText,   color: '#ff9500', unit: 'g'   },
              { label: 'Fat',       value: fatText,      set: setFatText,     color: '#c084fc', unit: 'g'   },
            ] as const).map(({ label, value, set, color: c, unit }) => (
              <View key={label} style={edS.field}>
                <Text style={edS.fieldLabel}>{label}</Text>
                <View style={edS.fieldRow}>
                  <TextInput
                    style={[edS.fieldInput, { color: c }]}
                    value={value}
                    onChangeText={set as any}
                    keyboardType="decimal-pad"
                    inputAccessoryViewID={DONE_BAR_ID}
                    selectTextOnFocus
                    selectionColor={c}
                  />
                  <Text style={edS.fieldUnit}>{unit}</Text>
                </View>
              </View>
            ))}
          </View>

          <Pressable
            style={({ pressed }) => [edS.saveBtn, pressed && { opacity: 0.80 }]}
            onPress={handleSave}
          >
            <LinearGradient
              colors={['rgba(255,149,0,0.80)', 'rgba(255,149,0,0.60)']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="checkmark-circle-outline" size={20} color="#ffffff" />
            <Text style={edS.saveBtnText}>Save Changes</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [edS.deleteBtn, pressed && { opacity: 0.80 }]}
            onPress={handleDelete}
          >
            <Ionicons name="trash-outline" size={18} color="rgba(255,80,80,0.80)" />
            <Text style={edS.deleteBtnText}>Delete Entry</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const edS = StyleSheet.create({
  mealDot:    { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },
  sectionLabel:{ marginTop: 20, marginBottom: 12 },
  sectionText: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.5 },
  fields: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  field:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.40)', borderRadius: 14, borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.12)', padding: 12, gap: 6 },
  fieldLabel: { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 0.8 },
  fieldRow:   { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  fieldInput: { fontSize: 22, fontWeight: '800', minWidth: 30 },
  fieldUnit:  { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.50)' },
  saveBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    borderRadius: 16, paddingVertical: 15, marginBottom: 10, overflow: 'hidden',
  },
  saveBtnText:   { fontSize: 16, fontWeight: '800', color: '#ffffff' },
  deleteBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 14, paddingVertical: 13,
    backgroundColor: 'rgba(255,60,60,0.10)', borderWidth: 1, borderColor: 'rgba(255,60,60,0.25)',
  },
  deleteBtnText: { fontSize: 14, fontWeight: '700', color: 'rgba(255,80,80,0.80)' },
});

// ─── Date Nav Row (compact frosted glass card) ────────────────────────────────

function DateNavRow({ selectedDate, onSelect, onOpenCalendar }: {
  selectedDate:   Date;
  onSelect:       (d: Date) => void;
  onOpenCalendar: () => void;
}) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    d.setHours(0, 0, 0, 0);
    return d;
  });

  const stripRef = useRef<ComponentRef<typeof ScrollView>>(null);

  return (
    <View style={dnS.card}>
      <LinearGradient
        colors={['rgba(255,255,255,0.04)', 'rgba(0,0,0,0.00)']}
        start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill} pointerEvents="none"
      />
      <ScrollView
        ref={stripRef}
        onContentSizeChange={() => stripRef.current?.scrollToEnd({ animated: false })}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flex: 1 }}
        contentContainerStyle={dnS.pillsContent}
      >
        {days.map(d => {
          const active = isSameDay(d, selectedDate);
          const isToday = isSameDay(d, new Date());
          const isYest  = (() => { const y = new Date(); y.setDate(y.getDate() - 1); return isSameDay(d, y); })();
          const label   = isToday ? 'Today' : isYest ? 'Yest.' : d.toLocaleDateString('en-US', { weekday: 'short' });
          return (
            <Pressable
              key={d.toISOString()}
              style={[dnS.pill, active && dnS.pillActive]}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onSelect(d); }}
            >
              <Text style={[dnS.pillLabel, active && dnS.pillLabelActive]}>{label}</Text>
              <Text style={[dnS.pillNum, active && dnS.pillNumActive]}>{d.getDate()}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={dnS.divider} />
      <Pressable
        style={({ pressed }) => [dnS.calBtn, pressed && { opacity: 0.55 }]}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onOpenCalendar(); }}
      >
        <Ionicons name="calendar-outline" size={19} color="rgba(255,255,255,0.42)" />
      </Pressable>
    </View>
  );
}

const dnS = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: 20, marginBottom: 14, height: 66,
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)',
    overflow: 'hidden',
  },
  pillsContent:    { paddingHorizontal: 6, gap: 3, alignItems: 'center', height: 66 },
  pill: {
    width: 44, height: 52,
    alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, borderWidth: 1,
    backgroundColor: 'transparent', borderColor: 'transparent',
  },
  pillActive:      { backgroundColor: 'rgba(255,149,0,0.15)', borderColor: 'rgba(255,149,0,0.38)' },
  pillLabel:       { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 0.2 },
  pillLabelActive: { color: '#ff9500' },
  pillNum:         { fontSize: 17, fontWeight: '900', color: 'rgba(255,255,255,0.70)', marginTop: 1 },
  pillNumActive:   { color: '#ff9500' },
  divider:         { width: 1, height: 34, backgroundColor: 'rgba(255,255,255,0.08)', marginHorizontal: 2 },
  calBtn:          { width: 50, height: 66, alignItems: 'center', justifyContent: 'center' },
});

// ─── Date Picker Modal ────────────────────────────────────────────────────────

function DatePickerModal({ visible, onClose, onSelect, title }: {
  visible:  boolean;
  onClose:  () => void;
  onSelect: (d: Date) => void;
  title:    string;
}) {
  const ty = useSharedValue(600);
  const op = useSharedValue(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 220 });
    } else {
      ty.value = withTiming(600, { duration: 280, easing: Easing.in(Easing.cubic) });
      op.value = withTiming(0, { duration: 260 });
      const t = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  const days = Array.from({ length: 365 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (i + 1));
    d.setHours(0, 0, 0, 0);
    return d;
  });

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[dsS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>
        <Animated.View style={[dpS.sheet, sheetStyle]}>
          <View style={dsS.handle} />
          <View style={dpS.header}>
            <Text style={dpS.title}>{title}</Text>
            <Pressable onPress={onClose} style={dsS.closeBtn}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.45)" />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            {days.map(d => (
              <Pressable
                key={d.toISOString()}
                style={({ pressed }) => [dpS.row, pressed && { opacity: 0.70 }]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onSelect(d); onClose(); }}
              >
                <View style={dpS.dateBox}>
                  <Text style={dpS.dateNum}>{d.getDate()}</Text>
                  <Text style={dpS.dateMon}>{d.toLocaleDateString('en-US', { month: 'short' })}</Text>
                </View>
                <View style={dpS.info}>
                  <Text style={dpS.dayLabel}>{dateLabel(d)}</Text>
                  <Text style={dpS.fullDate}>{d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.20)" />
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const dpS = StyleSheet.create({
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(4,8,20,0.97)',
    borderTopLeftRadius: 26, borderTopRightRadius: 26,
    borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 20, paddingBottom: 52, maxHeight: '75%',
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.7, shadowRadius: 28,
  },
  header:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16,
              borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)', marginBottom: 4 },
  title:    { fontSize: 17, fontWeight: '800', color: '#ffffff' },
  row:      { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14,
              borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)' },
  dateBox:  { width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(255,149,0,0.12)',
              borderWidth: 1, borderColor: 'rgba(255,149,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  dateNum:  { fontSize: 18, fontWeight: '900', color: '#ff9500', lineHeight: 20 },
  dateMon:  { fontSize: 10, fontWeight: '700', color: 'rgba(255,149,0,0.60)', letterSpacing: 0.5 },
  info:     { flex: 1 },
  dayLabel: { fontSize: 14, fontWeight: '700', color: '#ffffff' },
  fullDate: { fontSize: 11, color: 'rgba(255,255,255,0.50)', marginTop: 2 },
});

// ─── History Picker Modal (full past dates for date navigation) ───────────────

function HistoryPickerModal({ visible, onClose, onSelect }: {
  visible:  boolean;
  onClose:  () => void;
  onSelect: (d: Date) => void;
}) {
  const ty = useSharedValue(600);
  const op = useSharedValue(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { if (visible) setMounted(true); }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      ty.value = withSpring(0, { damping: 22, stiffness: 200 });
      op.value = withTiming(1, { duration: 220 });
    } else {
      ty.value = withTiming(600, { duration: 280, easing: Easing.in(Easing.cubic) });
      op.value = withTiming(0, { duration: 260 });
      const t = setTimeout(() => setMounted(false), 300);
      return () => clearTimeout(t);
    }
  }, [visible, mounted]);

  const sheetStyle    = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: op.value }));

  // Build months for the past year
  type MonthGroup = { key: string; label: string; days: Date[] };
  const months: MonthGroup[] = [];
  let cur = '';
  for (let i = 0; i < 365; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (key !== cur) {
      cur = key;
      months.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        days: [],
      });
    }
    months[months.length - 1].days.push(d);
  }

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[dsS.backdrop, backdropStyle]} />
        </TouchableWithoutFeedback>
        <Animated.View style={[hpS.sheet, sheetStyle]}>
          <View style={dsS.handle} />
          <View style={hpS.header}>
            <View>
              <Text style={hpS.title}>Food History</Text>
              <Text style={hpS.subtitle}>Select a date to view past logs</Text>
            </View>
            <Pressable onPress={onClose} style={dsS.closeBtn}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.45)" />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} style={hpS.scroll}>
            {months.map(month => (
              <View key={month.key}>
                <View style={hpS.monthHeader}>
                  <Text style={hpS.monthLabel}>{month.label.toUpperCase()}</Text>
                </View>
                <View style={hpS.daysGrid}>
                  {month.days.map(d => {
                    const today = isSameDay(d, new Date());
                    const yest  = (() => { const y = new Date(); y.setDate(y.getDate() - 1); return isSameDay(d, y); })();
                    const topLabel = today ? 'Today' : yest ? 'Yest.' : d.toLocaleDateString('en-US', { weekday: 'short' });
                    return (
                      <Pressable
                        key={d.toISOString()}
                        style={({ pressed }) => [hpS.dayBtn, pressed && { opacity: 0.65 }]}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          onSelect(d);
                          onClose();
                        }}
                      >
                        <Text style={[hpS.dayWeekday, today && hpS.dayTodayAccent]}>{topLabel}</Text>
                        <Text style={[hpS.dayNum, today && hpS.dayTodayAccent]}>{d.getDate()}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
            <View style={{ height: 20 }} />
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const hpS = StyleSheet.create({
  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(4,8,20,0.97)',
    borderTopLeftRadius: 26, borderTopRightRadius: 26,
    borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 20, paddingBottom: 52, maxHeight: '82%',
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.7, shadowRadius: 28,
  },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)',
    marginBottom: 8,
  },
  title:    { fontSize: 18, fontWeight: '800', color: '#ffffff' },
  subtitle: { fontSize: 12, color: 'rgba(255,255,255,0.50)', marginTop: 2 },
  scroll:   { flex: 1 },
  monthHeader: {
    paddingVertical: 10, marginTop: 6,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)',
    marginBottom: 6,
  },
  monthLabel: {
    fontSize: 10, fontWeight: '800', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.8,
  },
  daysGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 4,
  },
  dayBtn: {
    width: 44, height: 52,
    alignItems: 'center', justifyContent: 'center',
    borderRadius: 12, borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.09)',
  },
  dayWeekday:     { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 0.2 },
  dayNum:         { fontSize: 17, fontWeight: '900', color: 'rgba(255,255,255,0.55)', marginTop: 1 },
  dayTodayAccent: { color: '#ff9500' },
});

// ─── Logged Meal Row ──────────────────────────────────────────────────────────

function MealRow({ item, onPress }: { item: LoggedMeal; onPress: (item: LoggedMeal) => void }) {
  const color = MEAL_COLOR[item.meal];
  return (
    <Pressable
      style={({ pressed }) => [mlS.row, pressed && { opacity: 0.72 }]}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPress(item); }}
    >
      <View style={[mlS.dot, { backgroundColor: color }]} />
      <View style={mlS.info}>
        <Text style={mlS.name} numberOfLines={1}>{item.name}</Text>
        <Text style={mlS.meta}>{item.brand ? `${item.brand} · ` : ''}{item.time}</Text>
      </View>
      <View style={mlS.right}>
        <Text style={[mlS.kcal, { color }]}>{item.kcal}</Text>
        <Text style={mlS.kcalUnit}>cal</Text>
      </View>
      <Ionicons name="pencil-outline" size={14} color="rgba(255,255,255,0.18)" style={mlS.editIcon} />
    </Pressable>
  );
}

const mlS = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  dot:      { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  info:     { flex: 1, gap: 3 },
  name:     { fontSize: 14, fontWeight: '700', color: '#ffffff' },
  meta:     { fontSize: 11, color: 'rgba(255,255,255,0.50)' },
  right:    { alignItems: 'flex-end' },
  kcal:     { fontSize: 16, fontWeight: '800' },
  kcalUnit: { fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.50)' },
  editIcon: { marginLeft: 2 },
});

// ─── Barcode lookup ───────────────────────────────────────────────────────────

async function lookupBarcode(barcode: string): Promise<FoodResult | null> {
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v0/product/${encodeURIComponent(barcode)}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.status !== 1 || !data.product) return null;
    return parseProduct(data.product);
  } catch { return null; }
}

// ─── Camera Modal ─────────────────────────────────────────────────────────────

type CameraMode = 'barcode' | 'scan' | null;

function CameraModal({ mode, onClose, onResult }: {
  mode:     CameraMode;
  onClose:  () => void;
  onResult: (result: FoodResult) => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [processing, setProcessing]     = useState(false);
  const [statusMsg,  setStatusMsg]      = useState('');
  const cameraRef   = useRef<CameraView>(null);
  const scanLockRef = useRef(false);

  useEffect(() => {
    if (mode === 'barcode') { scanLockRef.current = false; setProcessing(false); setStatusMsg(''); }
    if (mode === 'scan')    { setProcessing(false); setStatusMsg(''); }
  }, [mode]);

  if (!mode) return null;

  if (!permission?.granted) {
    return (
      <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
        <View style={camS.root}>
          <AppBackground />
          <SafeAreaView style={camS.permContent}>
            <Ionicons name="camera-outline" size={56} color="rgba(255,255,255,0.35)" />
            <Text style={camS.permTitle}>Camera Access</Text>
            <Text style={camS.permBody}>Redy needs camera access to scan barcodes and identify food.</Text>
            <Pressable style={({ pressed }) => [camS.permBtn, pressed && { opacity: 0.82 }]} onPress={requestPermission}>
              <Text style={camS.permBtnText}>Allow Camera</Text>
            </Pressable>
            <Pressable style={camS.permCancel} onPress={onClose}>
              <Text style={camS.permCancelText}>Not Now</Text>
            </Pressable>
          </SafeAreaView>
        </View>
      </Modal>
    );
  }

  const handleBarcode = async ({ data }: BarcodeScanningResult) => {
    if (scanLockRef.current) return;
    scanLockRef.current = true;
    setProcessing(true);
    setStatusMsg('Looking up product…');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const result = await lookupBarcode(data);
    if (result) {
      onResult(result);
    } else {
      setStatusMsg('Product not found. Try another barcode.');
      setTimeout(() => { setStatusMsg(''); setProcessing(false); scanLockRef.current = false; }, 2200);
    }
  };

  const handleCapture = async () => {
    if (processing || !cameraRef.current) return;
    setProcessing(true);
    setStatusMsg('Analyzing food…');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    try {
      const photo = await cameraRef.current.takePictureAsync({ base64: true, quality: 0.65 });
      if (!photo?.base64) throw new Error('No image data captured');
      const claude = await identifyFoodFromImage(photo.base64);
      const result: FoodResult = {
        id: `ai-${Date.now()}`, name: claude.name, brand: claude.brand,
        kcalPerServing: claude.kcalPerServing, proteinPerServing: claude.proteinPerServing,
        carbsPerServing: claude.carbsPerServing, fatPerServing: claude.fatPerServing,
        serving: claude.serving, servingGrams: claude.servingGrams, imageUrl: '',
      };
      onResult(result);
    } catch (err: any) {
      const msg = err?.message ?? 'Could not identify food. Try a clearer photo.';
      setStatusMsg(msg);
      setTimeout(() => { setStatusMsg(''); setProcessing(false); }, 3500);
    }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={camS.root}>
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={mode === 'barcode' ? {
            barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr'],
          } : undefined}
          onBarcodeScanned={mode === 'barcode' ? handleBarcode : undefined}
        />
        <SafeAreaView style={camS.overlay} pointerEvents="box-none">
          <View style={camS.header}>
            <Pressable style={camS.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={22} color="#ffffff" />
            </Pressable>
            <Text style={camS.headerTitle}>{mode === 'barcode' ? 'Scan Barcode' : 'Identify Food'}</Text>
            <View style={{ width: 40 }} />
          </View>

          {mode === 'barcode' && (
            <View style={camS.reticleWrap} pointerEvents="none">
              <View style={camS.reticle}>
                <View style={[camS.corner, camS.cornerTL]} />
                <View style={[camS.corner, camS.cornerTR]} />
                <View style={[camS.corner, camS.cornerBL]} />
                <View style={[camS.corner, camS.cornerBR]} />
              </View>
              <View style={camS.statusBubble}>
                <Text style={camS.statusText}>
                  {processing ? statusMsg : 'Align barcode within the frame'}
                </Text>
                {processing && !statusMsg.includes('not found') && (
                  <ActivityIndicator size="small" color="#ff9500" style={{ marginTop: 8 }} />
                )}
              </View>
            </View>
          )}

          {mode === 'scan' && (
            <View style={camS.captureWrap} pointerEvents="box-none">
              {statusMsg ? <View style={camS.statusBubble}><Text style={camS.statusText}>{statusMsg}</Text></View> : null}
              <Pressable
                style={({ pressed }) => [camS.shutterBtn, processing && camS.shutterDisabled, pressed && !processing && { opacity: 0.80 }]}
                onPress={handleCapture}
                disabled={processing}
              >
                {processing
                  ? <ActivityIndicator color="#000000" size="small" />
                  : <View style={camS.shutterInner} />
                }
              </Pressable>
              {!processing && <Text style={camS.captureHint}>Take a clear photo of the food</Text>}
            </View>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const camS = StyleSheet.create({
  root:    { flex: 1, backgroundColor: '#000000' },
  overlay: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14,
    backgroundColor: 'rgba(0,0,0,0.50)',
  },
  closeBtn:    { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)',
                 alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#ffffff' },
  reticleWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 32 },
  reticle:     { width: 270, height: 170 },
  corner:      { position: 'absolute', width: 26, height: 26, borderColor: '#ff9500', borderWidth: 3 },
  cornerTL:    { top: 0,    left: 0,   borderBottomWidth: 0, borderRightWidth: 0,  borderTopLeftRadius: 5     },
  cornerTR:    { top: 0,    right: 0,  borderBottomWidth: 0, borderLeftWidth: 0,   borderTopRightRadius: 5    },
  cornerBL:    { bottom: 0, left: 0,   borderTopWidth: 0,    borderRightWidth: 0,  borderBottomLeftRadius: 5  },
  cornerBR:    { bottom: 0, right: 0,  borderTopWidth: 0,    borderLeftWidth: 0,   borderBottomRightRadius: 5 },
  statusBubble: { backgroundColor: 'rgba(0,0,0,0.68)', borderRadius: 16,
                  paddingHorizontal: 22, paddingVertical: 12, alignItems: 'center' },
  statusText:   { fontSize: 14, color: '#ffffff', fontWeight: '600', textAlign: 'center', lineHeight: 20 },
  captureWrap:  { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 50, gap: 18 },
  shutterBtn: {
    width: 76, height: 76, borderRadius: 38, backgroundColor: '#ffffff',
    borderWidth: 5, borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#ffffff', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.6, shadowRadius: 18,
  },
  shutterDisabled: { backgroundColor: 'rgba(255,255,255,0.45)', borderColor: 'transparent' },
  shutterInner:    { width: 58, height: 58, borderRadius: 29, backgroundColor: '#ffffff' },
  captureHint:     { fontSize: 13, color: 'rgba(255,255,255,0.65)', fontWeight: '500', textAlign: 'center' },
  permContent: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40, gap: 16 },
  permTitle:   { fontSize: 24, fontWeight: '800', color: '#ffffff', marginTop: 8 },
  permBody:    { fontSize: 15, color: 'rgba(255,255,255,0.55)', textAlign: 'center', lineHeight: 22 },
  permBtn:     { backgroundColor: '#ff9500', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 50, marginTop: 12 },
  permBtnText: { fontSize: 16, fontWeight: '700', color: '#ffffff' },
  permCancel:      { padding: 12 },
  permCancelText:  { fontSize: 14, color: 'rgba(255,255,255,0.60)', fontWeight: '600' },
});

// ─── foodLogToMeal ────────────────────────────────────────────────────────────

function foodLogToMeal(log: FoodLog): LoggedMeal {
  const t = log.logged_at ? new Date(log.logged_at) : new Date();
  return {
    id:      log.id ?? `db-${Math.random()}`,
    dbId:    log.id,
    name:    log.food_name,
    brand:   '',
    kcal:    log.calories,
    protein: log.protein,
    carbs:   log.carbs,
    fat:     log.fat,
    time:    t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
    meal:    log.meal_type as MealType,
  };
}

// ─── Food Screen ──────────────────────────────────────────────────────────────

export default function FoodScreen() {
  const { userId } = useAuth();
  const uid = userId ?? '';

  // Personal targets from the user's profile (falls back to defaults)
  const { data: progress } = useProgress();
  const KCAL_TARGET   = progress?.targets.kcal ?? DEFAULT_TARGETS.kcal;
  const MACRO_TARGETS = progress?.targets ?? DEFAULT_TARGETS;
  useFocusEffect(useCallback(() => { void refreshProgress(userId); }, [userId]));

  const [query,          setQuery]          = useState('');
  const [results,        setResults]        = useState<FoodResult[]>([]);
  const [loading,        setLoading]        = useState(false);
  const [error,          setError]          = useState<string | null>(null);
  const [meals,          setMeals]          = useState<LoggedMeal[]>([]);
  const [selectedFood,   setSelectedFood]   = useState<FoodResult | null>(null);
  const [sheetVisible,   setSheetVisible]   = useState(false);
  const [saveStatus,     setSaveStatus]     = useState<ToastStatus>(null);
  const [cameraMode,     setCameraMode]     = useState<CameraMode>(null);
  const [searchFocused,  setSearchFocused]  = useState(false);
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const focusSearch = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    setTimeout(() => searchRef.current?.focus(), 150);
  }, []);
  useEffect(() => onUIEvent('food:search', focusSearch), [focusSearch]);

  // Edit sheet
  const [editItem,       setEditItem]       = useState<LoggedMeal | null>(null);
  const [editVisible,    setEditVisible]    = useState(false);

  // Date selector
  const todayStart = (() => { const d = new Date(); d.setHours(0,0,0,0); return d; })();
  const [selectedDate, setSelectedDate]     = useState<Date>(todayStart);

  // Copy from date
  const [copyMealType,    setCopyMealType]    = useState<MealType | null>(null);
  const [datePickerOpen,  setDatePickerOpen]  = useState(false);

  // History picker (calendar icon)
  const [historyPickerOpen, setHistoryPickerOpen] = useState(false);

  // Favorites + recents
  const [favorites,  setFavorites]  = useState<FoodResult[]>([]);
  const [recentFoods, setRecentFoods] = useState<FoodResult[]>([]);

  // ── Load favorites + recents on mount ────────────────────────────────────
  useEffect(() => {
    if (!uid) return;
    loadFavorites(uid).then(setFavorites);
    loadRecents(uid).then(setRecentFoods);
  }, [uid]);

  // ── Load food logs for selected date ─────────────────────────────────────
  const loadMeals = useCallback(async (date: Date) => {
    if (!uid) return;
    try {
      const logs = await fetchFoodLogsForDate(uid, date);
      setMeals(logs.map(foodLogToMeal));
    } catch {
      // Offline / server unreachable — show nothing rather than made-up meals
      setMeals([]);
    }
  }, [uid]);

  useEffect(() => { loadMeals(selectedDate); }, [selectedDate, loadMeals]);

  const handleDateSelect = useCallback((d: Date) => {
    setSelectedDate(d);
    setQuery('');
  }, []);

  // ── Camera result handler ─────────────────────────────────────────────────
  const handleCameraResult = useCallback((result: FoodResult) => {
    setCameraMode(null);
    setSelectedFood(result);
    setSheetVisible(true);
  }, []);

  const debounceRef  = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastQueryRef = useRef('');

  // ── Dynamic totals ────────────────────────────────────────────────────────
  const kcalLogged  = meals.reduce((a, m) => a + m.kcal,    0);
  const macroLogged = {
    protein: Math.round(meals.reduce((a, m) => a + m.protein, 0) * 10) / 10,
    carbs:   Math.round(meals.reduce((a, m) => a + m.carbs,   0) * 10) / 10,
    fat:     Math.round(meals.reduce((a, m) => a + m.fat,     0) * 10) / 10,
  };
  const kcalPct = Math.min(kcalLogged / KCAL_TARGET, 1);

  // ── Search ────────────────────────────────────────────────────────────────
  const doSearch = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await searchFood(q);
      if (lastQueryRef.current === q) setResults(data);
    } catch (err: any) {
      if (lastQueryRef.current === q) {
        const isTimeout = err?.name === 'AbortError' || err?.message?.includes('abort');
        setError(isTimeout ? 'timeout' : 'network');
        setResults([]);
      }
    } finally {
      if (lastQueryRef.current === q) setLoading(false);
    }
  }, []);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    const q = query.trim();
    lastQueryRef.current = q;
    if (q.length < 3) { setResults([]); setError(null); setLoading(false); return; }
    setLoading(true);
    debounceRef.current = setTimeout(() => doSearch(q), 450);
    return () => clearTimeout(debounceRef.current);
  }, [query, doSearch]);

  // ── Sheet handlers ────────────────────────────────────────────────────────
  const openSheet = useCallback((item: FoodResult) => {
    setSelectedFood(item);
    setSheetVisible(true);
  }, []);

  const handleAdd = useCallback(async (item: FoodResult, scale: number, meal: MealType) => {
    if (!uid) { setSheetVisible(false); requireAccount(uid, 'food', { afterModal: true }); return; }
    const now     = new Date();
    const kcal    = Math.round(item.kcalPerServing    * scale);
    const protein = Math.round(item.proteinPerServing * scale * 10) / 10;
    const carbs   = Math.round(item.carbsPerServing   * scale * 10) / 10;
    const fat     = Math.round(item.fatPerServing     * scale * 10) / 10;

    const tempId = item.id + '-' + Date.now();
    setMeals(prev => [{
      id: tempId, name: item.name, brand: item.brand,
      kcal, protein, carbs, fat,
      time: now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      meal,
    }, ...prev]);
    setSheetVisible(false);
    setQuery('');

    // Update recents
    const newRecents = [item, ...recentFoods.filter(r => r.id !== item.id)].slice(0, 10);
    setRecentFoods(newRecents);
    if (uid) saveRecents(uid, newRecents);

    // Persist to Supabase (insert for selected date or today)
    const loggedAt = isSameDay(selectedDate, new Date())
      ? now.toISOString()
      : (() => {
          const d = new Date(selectedDate);
          d.setHours(12, 0, 0, 0);
          return d.toISOString();
        })();

    setSaveStatus('saving');
    try {
      const saved = await insertFoodLog({
        user_id: uid, food_name: item.name,
        calories: kcal, protein, carbs, fat,
        meal_type: meal, logged_at: loggedAt,
      });
      // Update tempId → real DB id
      setMeals(prev => prev.map(m => m.id === tempId ? { ...m, dbId: saved.id } : m));
      setSaveStatus('saved');
    } catch {
      // Not saved — take it back off the list so the totals stay truthful
      setMeals(prev => prev.filter(m => m.id !== tempId));
      setSaveStatus('error');
    } finally {
      setTimeout(() => setSaveStatus(null), 2400);
    }
  }, [recentFoods, selectedDate, uid]);

  // ── Edit handlers ─────────────────────────────────────────────────────────
  const handleEditSave = useCallback(async (id: string, updates: { kcal: number; protein: number; carbs: number; fat: number }) => {
    setEditVisible(false);
    setMeals(prev => prev.map(m =>
      (m.dbId === id || m.id === id)
        ? { ...m, kcal: updates.kcal, protein: updates.protein, carbs: updates.carbs, fat: updates.fat }
        : m,
    ));
    setSaveStatus('saving');
    try {
      await updateFoodLog(id, { calories: updates.kcal, protein: updates.protein, carbs: updates.carbs, fat: updates.fat });
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    } finally {
      setTimeout(() => setSaveStatus(null), 2400);
    }
  }, []);

  const handleEditDelete = useCallback(async (id: string) => {
    setEditVisible(false);
    let removed: LoggedMeal[] = [];
    setMeals(prev => {
      removed = prev.filter(m => m.dbId === id || m.id === id);
      return prev.filter(m => m.dbId !== id && m.id !== id);
    });
    try {
      await deleteFoodLog(id);
    } catch {
      // Delete didn't reach the server — put the entry back so it doesn't "reappear" later
      setMeals(prev => [...removed, ...prev]);
      setSaveStatus('error');
      setTimeout(() => setSaveStatus(null), 2400);
    }
  }, []);

  // ── Favorites ─────────────────────────────────────────────────────────────
  const handleToggleFavorite = useCallback((item: FoodResult) => {
    if (!uid) { setSheetVisible(false); requireAccount(uid, 'favorite', { afterModal: true }); return; }
    setFavorites(prev => {
      const exists = prev.some(f => f.id === item.id);
      const next   = exists ? prev.filter(f => f.id !== item.id) : [item, ...prev];
      saveFavorites(uid, next);
      return next;
    });
  }, [uid]);

  // ── Copy from date ────────────────────────────────────────────────────────
  const handleCopyDate = useCallback(async (fromDate: Date) => {
    if (!copyMealType) return;
    setSaveStatus('saving');
    try {
      const logs = await fetchFoodLogsForDate(uid, fromDate);
      const toDate = selectedDate;
      const filtered = logs.filter(l => l.meal_type === copyMealType);
      if (!filtered.length) { setSaveStatus('error'); setTimeout(() => setSaveStatus(null), 2400); return; }

      const loggedAt = (() => { const d = new Date(toDate); d.setHours(12, 0, 0, 0); return d.toISOString(); })();

      const inserts = await Promise.all(filtered.map(l => insertFoodLog({
        user_id: uid, food_name: l.food_name,
        calories: l.calories, protein: l.protein, carbs: l.carbs, fat: l.fat,
        meal_type: l.meal_type, logged_at: loggedAt,
      })));

      const newMeals: LoggedMeal[] = inserts.map(foodLogToMeal);
      setMeals(prev => [...prev, ...newMeals]);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    } finally {
      setCopyMealType(null);
      setTimeout(() => setSaveStatus(null), 2400);
    }
  }, [copyMealType, selectedDate, uid]);

  const showResults     = query.trim().length >= 3;
  const showSuggestions = searchFocused && !showResults;

  // ── Meal groups ───────────────────────────────────────────────────────────
  const mealGroups = meals.reduce<Partial<Record<MealType, LoggedMeal[]>>>((acc, m) => {
    (acc[m.meal] ??= []).push(m);
    return acc;
  }, {});

  const isToday      = isSameDay(selectedDate, new Date());
  const dateHeaderStr = isToday
    ? new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    : selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <View style={s.root}>
      <AppBackground />

      <CameraModal mode={cameraMode} onClose={() => setCameraMode(null)} onResult={handleCameraResult} />

      <FoodDetailSheet
        item={selectedFood}
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        onAdd={handleAdd}
        isFavorited={selectedFood ? favorites.some(f => f.id === selectedFood.id) : false}
        onToggleFavorite={handleToggleFavorite}
      />

      <EditLogSheet
        item={editItem}
        visible={editVisible}
        onClose={() => setEditVisible(false)}
        onSave={handleEditSave}
        onDelete={handleEditDelete}
      />

      <DatePickerModal
        visible={datePickerOpen}
        onClose={() => { setDatePickerOpen(false); setCopyMealType(null); }}
        onSelect={handleCopyDate}
        title={`Copy ${copyMealType ?? ''} From`}
      />

      <HistoryPickerModal
        visible={historyPickerOpen}
        onClose={() => setHistoryPickerOpen(false)}
        onSelect={handleDateSelect}
      />

      <SafeAreaView style={s.safe}>
        <SaveToast status={saveStatus} />

        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={s.title}>Food</Text>
            <Text style={s.date}>{dateHeaderStr}</Text>
          </View>
          <View style={s.calorieBadge}>
            <Text style={s.kcalConsumed}>{kcalLogged.toLocaleString()}</Text>
            <Text style={s.kcalSep}> / </Text>
            <Text style={s.kcalTarget}>{KCAL_TARGET.toLocaleString()}</Text>
            <Text style={s.kcalLabel}> cal</Text>
          </View>
        </View>

        {/* Date nav row */}
        <DateNavRow
          selectedDate={selectedDate}
          onSelect={handleDateSelect}
          onOpenCalendar={() => setHistoryPickerOpen(true)}
        />

        <ScrollView
          ref={scrollRef}
          style={s.scroll}
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >

          {/* Calorie ring card */}
          <View style={s.calorieCard}>
            <LinearGradient
              colors={['rgba(255,149,0,0.10)', 'rgba(0,0,0,0.00)']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill} pointerEvents="none"
            />
            {kcalLogged === 0 ? (
              <View style={s.freshDay}>
                <Text style={s.freshNum}>{KCAL_TARGET.toLocaleString()}</Text>
                <Text style={s.freshLabel}>cal to go {isToday ? 'today' : 'this day'}</Text>
                <Text style={s.freshMacros}>
                  Targets · Protein {MACRO_TARGETS.protein}g · Carbs {MACRO_TARGETS.carbs}g · Fat {MACRO_TARGETS.fat}g
                </Text>
              </View>
            ) : (
              <>
              <View style={s.ringWrap}>
                <View style={s.ringTrack}>
                  <View style={[s.ringFill, { transform: [{ rotate: `${kcalPct * 360 - 90}deg` }] }]} />
                  <View style={s.ringCenter}>
                    <Text style={s.ringPct}>{Math.round(kcalPct * 100)}%</Text>
                    <Text style={s.ringLabel}>daily goal</Text>
                  </View>
                </View>
                <View style={s.ringRemain}>
                  <Text style={s.ringRemainNum}>{Math.max(0, KCAL_TARGET - kcalLogged).toLocaleString()}</Text>
                  <Text style={s.ringRemainLabel}>cal remaining</Text>
                </View>
              </View>
              <View style={s.macroRow}>
                <MacroBar label="PROTEIN" logged={macroLogged.protein} target={MACRO_TARGETS.protein} color="#4a90e2" />
                <View style={s.macroDivider} />
                <MacroBar label="CARBS"   logged={macroLogged.carbs}   target={MACRO_TARGETS.carbs}   color="#ff9500" />
                <View style={s.macroDivider} />
                <MacroBar label="FAT"     logged={macroLogged.fat}     target={MACRO_TARGETS.fat}     color="#c084fc" />
              </View>
              </>
            )}
          </View>

          {/* Quick Add Bar */}
          <View style={s.sectionHeader}>
            <Text style={s.sectionLabel}>QUICK ADD</Text>
          </View>
          <View style={s.quickRow}>
            {([
              { icon: 'camera-outline',  label: 'Snap a Photo', color: '#ff9500' },
              { icon: 'barcode-outline', label: 'Scan Barcode', color: '#4a90e2' },
            ] as const).map(({ icon, label, color }) => (
              <Pressable
                key={label}
                style={({ pressed }) => [s.quickCard, pressed && { opacity: 0.72 }]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  if (label === 'Snap a Photo') { if (requireAccount(uid, 'scan')) setCameraMode('scan'); return; }
                  if (label === 'Scan Barcode') { setCameraMode('barcode'); return; }
                }}
              >
                <LinearGradient
                  colors={[color + '14', 'rgba(0,0,0,0.00)']}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill} pointerEvents="none"
                />
                <View style={[s.quickIconBox, { backgroundColor: color + '22', borderColor: color + '40' }]}>
                  <Ionicons name={icon} size={24} color={color} />
                </View>
                <Text style={s.quickLabel}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {/* Search Bar */}
          <View style={s.searchWrap}>
          <View style={[s.searchRow, s.searchRowInWrap, searchFocused && s.searchRowFocused]}>
            <Ionicons name="search-outline" size={17} color="rgba(255,255,255,0.35)" />
            <TextInput
              ref={searchRef}
              style={s.searchInput}
              value={query}
              onChangeText={setQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder="Search foods or brands"
              placeholderTextColor="rgba(255,255,255,0.45)"
              selectionColor="#ff9500"
              returnKeyType="search"
              clearButtonMode="while-editing"
              autoCorrect={false}
              autoCapitalize="none"
            />
            {loading && <ActivityIndicator size="small" color="#ff9500" />}
          </View>
          {(searchFocused || query.length > 0) && (
            <Pressable
              onPress={() => { setQuery(''); Keyboard.dismiss(); }}
              hitSlop={8}
              style={({ pressed }) => pressed && { opacity: 0.6 }}
              accessibilityRole="button"
              accessibilityLabel="Cancel search"
            >
              <Text style={s.searchCancel}>Cancel</Text>
            </Pressable>
          )}
          </View>

          {/* Search Suggestions */}
          {showSuggestions && (
            <>
              <View style={s.sectionHeader}>
                <Text style={s.sectionLabel}>SUGGESTIONS</Text>
              </View>
              <View style={s.glassCard}>
                <LinearGradient
                  colors={['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.00)']}
                  start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                  style={StyleSheet.absoluteFill} pointerEvents="none"
                />
                <SearchSuggestions
                  favorites={favorites}
                  recents={recentFoods}
                  onTap={openSheet}
                />
              </View>
            </>
          )}

          {/* Search Results */}
          {showResults && (
            <>
              <View style={s.sectionHeader}>
                <Text style={s.sectionLabel}>RESULTS</Text>
                {!loading && !error && results.length > 0 && (
                  <Text style={s.resultCount}>{results.length}</Text>
                )}
              </View>
              <View style={s.glassCard}>
                <LinearGradient
                  colors={['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.00)']}
                  start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                  style={StyleSheet.absoluteFill} pointerEvents="none"
                />
                {error ? (
                  <View style={s.emptyState}>
                    <Ionicons
                      name={error === 'timeout' ? 'timer-outline' : 'cloud-offline-outline'}
                      size={32} color="rgba(255,255,255,0.18)"
                    />
                    <Text style={s.emptyText}>
                      {error === 'timeout'
                        ? 'Searching took too long, tap to try again'
                        : 'Could not reach the food database. Check your connection.'}
                    </Text>
                    <Pressable
                      style={({ pressed }) => [s.retryBtn, pressed && { opacity: 0.75 }]}
                      onPress={() => { setError(null); doSearch(query.trim()); }}
                    >
                      <Ionicons name="refresh-outline" size={14} color="#ff9500" />
                      <Text style={s.retryText}>Try again</Text>
                    </Pressable>
                  </View>
                ) : loading ? (
                  <SearchSkeleton />
                ) : results.length === 0 ? (
                  <View style={s.emptyState}>
                    <Ionicons name="search-outline" size={32} color="rgba(255,255,255,0.18)" />
                    <Text style={s.emptyText}>No results for "{query.trim()}"</Text>
                    <Text style={s.emptyHint}>Try a different spelling or brand name</Text>
                  </View>
                ) : (
                  <>
                    {results.map((item, i) => (
                      <View key={item.id} style={i === results.length - 1 ? { borderBottomWidth: 0 } : undefined}>
                        <FoodResultRow item={item} onTap={openSheet} />
                      </View>
                    ))}
                    <View style={s.attribution}>
                      <Ionicons name="information-circle-outline" size={13} color="rgba(255,255,255,0.22)" />
                      <Text style={s.attributionText}>
                        Powered by{' '}
                        <Text style={s.attributionLink}>Open Food Facts</Text>
                        {' '}(openfoodfacts.org) · CC BY-SA
                      </Text>
                    </View>
                  </>
                )}
              </View>
            </>
          )}

          {/* Today's / Selected Meals */}
          {!showResults && !showSuggestions && (
            <>
              <View style={s.sectionHeader}>
                <Text style={s.sectionLabel}>{isToday ? "TODAY'S MEALS" : dateHeaderStr.toUpperCase()}</Text>
                <Text style={s.kcalBadge}>{kcalLogged.toLocaleString()} cal</Text>
              </View>
              {meals.length === 0 ? (
                <Pressable style={s.mealsEmpty} onPress={focusSearch}>
                  <Ionicons name="restaurant-outline" size={22} color="rgba(255,255,255,0.55)" />
                  <View style={{ flex: 1 }}>
                    <Text style={s.mealsEmptyTitle}>Nothing logged {isToday ? 'today' : 'this day'}</Text>
                    <Text style={s.mealsEmptyText}>Search, scan a barcode, or snap a photo to add your first meal.</Text>
                  </View>
                </Pressable>
              ) : MEAL_ORDER.filter(m => mealGroups[m]?.length).map(mealType => {
                const group = mealGroups[mealType];
                const color = MEAL_COLOR[mealType];
                const groupKcal = group?.reduce((a, m) => a + m.kcal, 0) ?? 0;
                return (
                  <View key={mealType} style={[s.mealGroup, { borderColor: color + '28' }]}>
                    <LinearGradient
                      colors={[color + '0a', 'rgba(0,0,0,0.00)']}
                      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill} pointerEvents="none"
                    />
                    <View style={s.mealGroupHeader}>
                      <View style={[s.mealGroupDot, { backgroundColor: color }]} />
                      <Text style={[s.mealGroupTitle, { color }]}>{mealType.toUpperCase()}</Text>
                      <View style={{ flex: 1 }} />
                      {groupKcal > 0 && <Text style={s.mealGroupKcal}>{groupKcal} cal</Text>}
                      <Pressable
                        style={s.mealMenuBtn}
                        hitSlop={8}
                        accessibilityLabel={`Copy ${mealType} from another day`}
                        onPress={() => {
                          if (!requireAccount(uid, 'food')) return;
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setCopyMealType(mealType);
                          setDatePickerOpen(true);
                        }}
                      >
                        <Ionicons name="ellipsis-horizontal" size={16} color="rgba(255,255,255,0.60)" />
                      </Pressable>
                    </View>
                    {group!.map((item, i) => (
                      <View key={item.id} style={i === group!.length - 1 ? { borderBottomWidth: 0 } : undefined}>
                        <MealRow item={item} onPress={m => { setEditItem(m); setEditVisible(true); }} />
                      </View>
                    ))}
                  </View>
                );
              })}
              {meals.length > 0 && (
                <View style={s.addToRow}>
                  {MEAL_ORDER.filter(m => !mealGroups[m]?.length).map(m => (
                    <Pressable key={m} style={({ pressed }) => [s.addToChip, pressed && { opacity: 0.7 }]} onPress={focusSearch}>
                      <Ionicons name="add" size={14} color={MEAL_COLOR[m]} />
                      <Text style={[s.addToText, { color: MEAL_COLOR[m] }]}>{m}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </>
          )}

        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root:  { flex: 1 },
  safe:  { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 130 },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10,
  },
  title: { fontSize: 28, fontWeight: '800', color: '#ffffff', letterSpacing: 0.5 },
  date:  { fontSize: 13, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  calorieBadge: {
    flexDirection: 'row', alignItems: 'baseline',
    backgroundColor: 'rgba(255,149,0,0.12)',
    borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,149,0,0.28)',
    paddingHorizontal: 12, paddingVertical: 7,
  },
  kcalConsumed: { fontSize: 16, fontWeight: '800', color: '#ff9500' },
  kcalSep:      { fontSize: 13, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
  kcalTarget:   { fontSize: 14, fontWeight: '700', color: 'rgba(255,255,255,0.60)' },
  kcalLabel:    { fontSize: 11, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },

  calorieCard: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,149,0,0.25)',
    padding: 20, marginBottom: 20, overflow: 'hidden', gap: 20,
  },
  ringWrap: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  ringTrack: {
    width: 72, height: 72, borderRadius: 36,
    borderWidth: 5, borderColor: 'rgba(255,149,0,0.14)',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  ringFill: {
    position: 'absolute', width: 72, height: 72, borderRadius: 36,
    borderWidth: 5, borderColor: '#ff9500',
    borderTopColor: 'transparent', borderRightColor: 'transparent',
  },
  ringCenter:      { alignItems: 'center', gap: 1 },
  ringPct:         { fontSize: 16, fontWeight: '900', color: '#ff9500' },
  ringLabel:       { fontSize: 10, fontWeight: '700', color: 'rgba(255,255,255,0.50)', letterSpacing: 0.5 },
  ringRemain:      { flex: 1, gap: 3 },
  ringRemainNum:   { fontSize: 28, fontWeight: '900', color: '#ffffff' },
  ringRemainLabel: { fontSize: 12, color: 'rgba(255,255,255,0.50)', fontWeight: '600' },
  macroRow:        { flexDirection: 'row' },
  macroDivider:    { width: 1, backgroundColor: 'rgba(255,255,255,0.08)', marginHorizontal: 12 },

  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  quickCard: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    padding: 14, overflow: 'hidden', alignItems: 'center', gap: 8,
  },
  quickIconBox: {
    width: 48, height: 48, borderRadius: 14, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  quickLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.55)', letterSpacing: 0.3 },

  searchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14, paddingVertical: 11, marginBottom: 20,
  },
  searchRowFocused: { borderColor: 'rgba(255,149,0,0.40)' },
  searchWrap:      { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  searchRowInWrap: { flex: 1, marginBottom: 0 },
  searchCancel:    { fontSize: 15, fontWeight: '600', color: '#ff9500' },
  searchInput: { flex: 1, fontSize: 15, color: '#ffffff', padding: 0 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionLabel:  { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.50)', letterSpacing: 1.4 },
  resultCount: {
    fontSize: 11, fontWeight: '700', color: '#ff9500',
    backgroundColor: 'rgba(255,149,0,0.15)',
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20,
  },
  kcalBadge: {
    fontSize: 11, fontWeight: '700', color: '#ff9500',
    backgroundColor: 'rgba(255,149,0,0.12)',
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20,
  },

  glassCard: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14, overflow: 'hidden', marginBottom: 20,
  },

  emptyState: { alignItems: 'center', paddingVertical: 36, gap: 10 },
  emptyText:  { fontSize: 13, color: 'rgba(255,255,255,0.50)', textAlign: 'center' },
  emptyHint:  { fontSize: 11, color: 'rgba(255,255,255,0.50)', textAlign: 'center' },
  retryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4,
    backgroundColor: 'rgba(255,149,0,0.12)',
    borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,149,0,0.30)',
    paddingHorizontal: 14, paddingVertical: 8,
  },
  retryText: { fontSize: 13, fontWeight: '700', color: '#ff9500' },

  attribution: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.07)',
    marginTop: 4,
  },
  attributionText: { fontSize: 11, color: 'rgba(255,255,255,0.50)', flex: 1 },
  attributionLink: { color: 'rgba(255,149,0,0.65)', fontWeight: '600' },

  mealGroup: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 18, borderWidth: 1,
    paddingHorizontal: 14, overflow: 'hidden', marginBottom: 14,
  },
  mealGroupHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  mealGroupDot:   { width: 8, height: 8, borderRadius: 4 },
  mealGroupTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  mealGroupKcal:  { fontSize: 13, fontWeight: '700', color: 'rgba(255,255,255,0.65)', fontVariant: ['tabular-nums'] },
  mealMenuBtn:    { width: 36, height: 36, alignItems: 'center', justifyContent: 'center',
                    borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.06)' },

  mealsEmpty: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 18,
    borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.18)',
  },
  mealsEmptyTitle: { fontSize: 15, fontWeight: '700', color: '#ffffff' },
  mealsEmptyText:  { fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  addToRow:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  addToChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 14,
    borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.40)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  addToText: { fontSize: 13, fontWeight: '700' },
  freshDay:    { paddingVertical: 4 },
  freshNum:    { fontSize: 40, fontWeight: '900', color: '#ffffff', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  freshLabel:  { fontSize: 15, fontWeight: '600', color: 'rgba(255,255,255,0.65)', marginTop: -2 },
  freshMacros: { fontSize: 13, color: 'rgba(255,255,255,0.55)', marginTop: 12 },
});
