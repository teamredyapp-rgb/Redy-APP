/**
 * Full-screen camera for scanning a barcode or snapping a photo of food. Camera access
 * is asked for here, when the person chose to use it, with the reason on screen.
 */

import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, IconButton, PressableScale, Txt } from '@/components/ui';
import { BigName } from '@/components/ui/figures';
import { identifyFoodFromImage } from '@/lib/claude';
import { font, haptic, layout, minHit, useTheme } from '@/theme';
import { lookupBarcode } from './api';
import type { FoodResult } from './types';

export type CameraMode = 'barcode' | 'photo' | null;

const ASK = 'Let Redy use the camera';
const COPY = {
  barcode: {
    title: 'Scan',
    icon: 'barcode-outline',
    why: 'Redy reads the barcode on a package to look up the food. Nothing is recorded.',
  },
  photo: {
    title: 'Snap it',
    icon: 'camera-outline',
    why: 'You take one photo of your food, and Redy estimates what is in it. You check the numbers before you add them.',
  },
} as const;

/** The screen the pictures were drawn on. */
const DRAWN = { width: 393, height: 852 };

interface Handlers {
  onClose: () => void;
  onResult: (food: FoodResult) => void;
  onSearchInstead: () => void;
}

export function CameraModal({ mode, guest, ...on }: Handlers & { mode: CameraMode; guest: boolean }) {
  if (!mode) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={on.onClose} statusBarTranslucent>
      <CameraBody mode={mode} guest={guest} {...on} />
    </Modal>
  );
}

function CameraBody({ mode, guest, ...on }: Handlers & { mode: Exclude<CameraMode, null>; guest: boolean }) {
  const [permission, requestPermission] = useCameraPermissions();
  if (!permission) return <Stage title={COPY[mode].title} onClose={on.onClose} />;
  if (!permission.granted) {
    return <PermissionPage mode={mode} blocked={!permission.canAskAgain} onAllow={() => { void requestPermission(); }} {...on} />;
  }
  return mode === 'barcode' ? <BarcodeScanner guest={guest} {...on} /> : <PhotoCapture {...on} />;
}

// ─── What every camera screen is made of ───────────────────────────────────────

/** The name and buttons over whatever the camera sees, dark at the top and bottom so they stay readable. */
function Stage({ title, onClose, light, feed, children }: {
  title: string;
  onClose: () => void;
  /** The flash, on or off. */
  light?: { on: boolean; toggle: () => void };
  feed?: ReactNode;
  children?: ReactNode;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {feed}
      <View pointerEvents="none" style={[st.topShade, { height: insets.top + 110 }]} />
      <View style={[st.top, { paddingTop: insets.top + 2 }]}>
        <IconButton icon="close" label="Close camera" onPress={onClose} />
        <Txt variant="nav" accessibilityRole="header" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{title}</Txt>
        {light ? (
          <IconButton
            icon="flash-outline"
            label={light.on ? 'Turn the flash off' : 'Turn the flash on'}
            tone={light.on ? 'onAccent' : 'text'}
            haptic="select"
            onPress={light.toggle}
            style={light.on ? { backgroundColor: c.accent, borderColor: c.accent } : undefined}
          />
        ) : <View style={{ width: minHit }} />}
      </View>
      {children}
    </View>
  );
}

/** What is written under the camera, and the buttons below it. */
function Below({ children, buttons }: { children: ReactNode; buttons: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[st.below, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}>
      <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: layout.screenPad - layout.dockPad, paddingBottom: 18 }}>{children}</View>
      <View style={{ gap: 10 }}>{buttons}</View>
    </View>
  );
}

/** Four lime corners around the place to hold the food. */
function Frame({ side, top, height }: { side: number; top: number; height?: number }) {
  const { c } = useTheme();
  const screen = useWindowDimensions();
  const left = (side * screen.width) / DRAWN.width;
  const corner = { borderColor: c.accent };
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left, right: left, top: (top * screen.height) / DRAWN.height, height: height ?? screen.width - left * 2 }}
    >
      <View style={[st.corner, corner, { top: 0, left: 0, borderBottomWidth: 0, borderRightWidth: 0, borderTopLeftRadius: 26 }]} />
      <View style={[st.corner, corner, { top: 0, right: 0, borderBottomWidth: 0, borderLeftWidth: 0, borderTopRightRadius: 26 }]} />
      <View style={[st.corner, corner, { bottom: 0, left: 0, borderTopWidth: 0, borderRightWidth: 0, borderBottomLeftRadius: 26 }]} />
      <View style={[st.corner, corner, { bottom: 0, right: 0, borderTopWidth: 0, borderLeftWidth: 0, borderBottomRightRadius: 26 }]} />
    </View>
  );
}

function SearchInstead({ onPress }: { onPress: () => void }) {
  return <Button label="Search by name instead" icon="search-outline" variant="secondary" haptic="select" onPress={onPress} />;
}

/** Cleared when the camera closes, so a late answer never opens the food sheet. */
function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  return alive;
}

// ─── Permission ────────────────────────────────────────────────────────────────

function PermissionPage({ mode, blocked, onAllow, onClose, onSearchInstead }: Handlers & {
  mode: Exclude<CameraMode, null>; blocked: boolean; onAllow: () => void;
}) {
  const { c } = useTheme();
  const { height } = useWindowDimensions();
  const copy = COPY[mode];
  return (
    <Stage title={copy.title} onClose={onClose}>
      <Frame side={46} top={220} height={230} />
      <View pointerEvents="none" style={[st.middle, { top: (220 * height) / DRAWN.height }]}>
        <Icon name={copy.icon} size={64} color={c.text} />
      </View>
      <Below
        buttons={(
          <>
            {blocked
              ? <Button label="Open Settings" onPress={() => { void Linking.openSettings().catch(() => {}); }} />
              : <Button label="Allow camera" onPress={onAllow} />}
            <SearchInstead onPress={onSearchInstead} />
          </>
        )}
      >
        <BigName size={44}>{ASK}</BigName>
        <Txt tone="soft" style={st.text}>
          {blocked ? 'The camera is turned off for Redy. Turn it on in Settings, then come back.' : copy.why}
        </Txt>
      </Below>
    </Stage>
  );
}

// ─── Barcode ───────────────────────────────────────────────────────────────────

type ScanPhase = 'ready' | 'busy' | 'missing' | 'error';

const SCAN_COPY: Record<ScanPhase, { title: string; text: string }> = {
  ready: { title: 'Line up the barcode', text: 'It scans by itself. Hold still for a second.' },
  busy: { title: 'Got it', text: 'Looking it up.' },
  missing: { title: 'Not in the list', text: 'The food database does not have this one. Scan it again, or search for it by name.' },
  error: { title: 'No answer', text: 'Redy could not reach the food database. Check your connection, then try again.' },
};

function BarcodeScanner({ guest, onClose, onResult, onSearchInstead }: Handlers & { guest: boolean }) {
  const { c } = useTheme();
  const alive = useAlive();
  const lock = useRef(false);
  const [phase, setPhase] = useState<ScanPhase>('ready');
  const [torch, setTorch] = useState(false);

  const onScanned = async ({ data }: BarcodeScanningResult) => {
    if (lock.current) return;
    lock.current = true;
    setPhase('busy');
    const found = await lookupBarcode(data);
    if (!alive.current) return;
    if (found.kind === 'found') {
      haptic('success');
      onResult(found.food);
      return;
    }
    haptic('warning');
    setPhase(found.kind);
  };

  const scanAgain = () => { lock.current = false; setPhase('ready'); };
  const failed = phase === 'missing' || phase === 'error';

  return (
    <Stage
      title={COPY.barcode.title}
      onClose={onClose}
      light={{ on: torch, toggle: () => setTorch(t => !t) }}
      feed={(
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr'] }}
          onBarcodeScanned={phase === 'ready' ? onScanned : undefined}
        />
      )}
    >
      <Frame side={46} top={220} height={230} />
      <Below
        buttons={(
          <>
            {failed && <Button label={phase === 'missing' ? 'Scan again' : 'Try again'} onPress={scanAgain} />}
            <SearchInstead onPress={onSearchInstead} />
          </>
        )}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BigName size={44}>{SCAN_COPY[phase].title}</BigName>
          {phase === 'busy' && <ActivityIndicator color={c.accent} accessibilityLabel="Looking it up" />}
        </View>
        <Txt tone="soft" style={st.text}>
          {SCAN_COPY[phase].text}
          {guest && phase === 'ready' && ' Saving a food needs a free account, and it stays here while you sign up.'}
        </Txt>
      </Below>
    </Stage>
  );
}

// ─── Photo ─────────────────────────────────────────────────────────────────────

const SHUTTER = 88;

function PhotoCapture({ onClose, onResult }: Handlers) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const alive = useAlive();
  const camera = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState(false);

  const capture = async () => {
    if (busy || !camera.current) return;
    setBusy(true);
    setError('');
    haptic('medium');
    try {
      const photo = await camera.current.takePictureAsync({ base64: true, quality: 0.65 });
      if (!photo?.base64) throw new Error("Couldn't take the photo. Try again.");
      const ai = await identifyFoodFromImage(photo.base64);
      if (!alive.current) return;
      onResult({
        id: `ai-${Date.now()}`,
        name: ai.name,
        brand: ai.brand,
        kcalPerServing: ai.kcalPerServing,
        proteinPerServing: ai.proteinPerServing,
        carbsPerServing: ai.carbsPerServing,
        fatPerServing: ai.fatPerServing,
        serving: ai.serving,
        servingGrams: ai.servingGrams,
        imageUrl: '',
        ai: { confidence: ai.confidence },
      });
    } catch (err) {
      if (!alive.current) return;
      setError((err as Error | null)?.message || "Couldn't identify the food. Try a clearer photo.");
      setBusy(false);
    }
  };

  return (
    <Stage
      title={COPY.photo.title}
      onClose={onClose}
      light={{ on: flash, toggle: () => setFlash(f => !f) }}
      feed={<CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" flash={flash ? 'on' : 'off'} />}
    >
      <Frame side={36} top={196} />
      <View style={[st.below, { alignItems: 'center', paddingBottom: insets.bottom + 24 }]}>
        <Txt accessibilityLiveRegion="polite" tone={error ? 'warn' : 'text'} style={st.hint}>
          {busy ? 'Working out what it is' : error || 'Fill the frame with the food, in good light'}
        </Txt>
        <PressableScale
          onPress={capture}
          disabled={busy}
          accessibilityLabel="Take photo"
          accessibilityState={{ busy }}
          style={[st.shutter, { borderColor: c.text }]}
        >
          <View style={[st.shutterInner, { backgroundColor: c.accent }]}>
            {busy && <ActivityIndicator color={c.onAccent} />}
          </View>
        </PressableScale>
      </View>
    </Stage>
  );
}

const st = StyleSheet.create({
  top: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingBottom: 10,
  },
  topShade: {
    position: 'absolute', top: 0, left: 0, right: 0,
    backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 100%)',
  },
  below: {
    position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 90, paddingHorizontal: layout.dockPad,
    backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.85) 45%, #000000 100%)',
  },
  middle: { position: 'absolute', left: 0, right: 0, height: 230, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: 54, height: 54, borderWidth: 4 },
  text: { fontSize: 16, lineHeight: 21, marginTop: 8 },
  hint: { fontFamily: font.semibold, textAlign: 'center', paddingHorizontal: 6, paddingBottom: 20 },
  shutter: { width: SHUTTER, height: SHUTTER, borderRadius: SHUTTER / 2, borderWidth: 5, alignItems: 'center', justifyContent: 'center' },
  shutterInner: {
    width: SHUTTER - 20, height: SHUTTER - 20, borderRadius: SHUTTER / 2 - 10, alignItems: 'center', justifyContent: 'center',
  },
});
