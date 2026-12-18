/**
 * Full-screen camera for scanning a barcode or snapping a photo of food.
 * Camera access is asked for here, when the person chose to use it, with the
 * reason on screen. Controls over the camera feed always use the dark palette
 * so they stay readable on any picture.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Modal, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, IconButton, PressableScale, Txt } from '@/components/ui';
import { useAuth } from '@/lib/authContext';
import { identifyFoodFromImage } from '@/lib/claude';
import { haptic, layout, minHit, palettes, radius, space, useTheme } from '@/theme';
import { lookupBarcode } from './api';
import type { FoodResult } from './types';

export type CameraMode = 'barcode' | 'photo' | null;

/** Over the camera feed: always the dark palette. */
const onFeed = palettes.dark;

const COPY = {
  barcode: {
    title: 'Scan a barcode',
    ask: 'Use your camera to scan barcodes',
    why: 'Redy reads the barcode on a package to look up the product and its nutrition. Nothing is recorded.',
  },
  photo: {
    title: 'Snap your food',
    ask: 'Use your camera to snap your food',
    why: 'Redy sends the photo to an AI service (Anthropic) to estimate what the food is and its nutrition. You check the estimate before adding it.',
  },
} as const;

export function CameraModal({ mode, guest, onClose, onResult, onSearchInstead }: {
  mode: CameraMode;
  guest: boolean;
  onClose: () => void;
  onResult: (food: FoodResult) => void;
  onSearchInstead: () => void;
}) {
  if (!mode) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <CameraBody mode={mode} guest={guest} onClose={onClose} onResult={onResult} onSearchInstead={onSearchInstead} />
    </Modal>
  );
}

function CameraBody({ mode, guest, onClose, onResult, onSearchInstead }: {
  mode: Exclude<CameraMode, null>;
  guest: boolean;
  onClose: () => void;
  onResult: (food: FoodResult) => void;
  onSearchInstead: () => void;
}) {
  const { c } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  // Photo scanning sends the picture to a third party, so each account is asked once
  const { userId } = useAuth();
  const consentKey = `${AI_CONSENT_KEY}_${userId}`;
  const [answer, setAnswer] = useState<{ key: string; agreed: boolean } | null>(null);
  useEffect(() => {
    if (mode !== 'photo') return;
    let stale = false;
    AsyncStorage.getItem(consentKey)
      .then(v => { if (!stale) setAnswer({ key: consentKey, agreed: v === 'true' }); })
      .catch(() => { if (!stale) setAnswer({ key: consentKey, agreed: false }); });
    return () => { stale = true; };
  }, [mode, consentKey]);
  // An answer read for another account doesn't count
  const aiConsent = mode !== 'photo' ? true : answer?.key === consentKey ? answer.agreed : null;

  if (aiConsent === null) {
    return (
      <View style={[st.fill, st.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator color={c.accentFg} accessibilityLabel="Loading" />
      </View>
    );
  }
  if (!aiConsent) {
    return (
      <AiConsentScreen
        onAgree={() => {
          AsyncStorage.setItem(consentKey, 'true').catch(() => {});
          setAnswer({ key: consentKey, agreed: true });
        }}
        onClose={onClose}
      />
    );
  }

  if (!permission) {
    return (
      <View style={[st.fill, st.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator color={c.accentFg} accessibilityLabel="Checking camera access" />
      </View>
    );
  }
  if (!permission.granted) {
    return (
      <PermissionScreen
        mode={mode}
        blocked={!permission.canAskAgain}
        onAllow={() => { void requestPermission(); }}
        onClose={onClose}
      />
    );
  }
  return mode === 'barcode'
    ? <BarcodeScanner guest={guest} onClose={onClose} onResult={onResult} onSearchInstead={onSearchInstead} />
    : <PhotoCapture onClose={onClose} onResult={onResult} />;
}

// ─── AI consent ────────────────────────────────────────────────────────────────

const AI_CONSENT_KEY = 'redy_ai_photo_consent';

function AiConsentScreen({ onAgree, onClose }: { onAgree: () => void; onClose: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[st.fill, {
        backgroundColor: c.bg,
        paddingTop: insets.top + space.sm,
        paddingBottom: Math.max(insets.bottom, space.lg) + space.md,
        paddingHorizontal: layout.screenPad,
      }]}
    >
      <IconButton icon="close" label="Close" onPress={onClose} />
      <View style={[st.flex, st.center, { gap: space.md, paddingHorizontal: space.sm }]}>
        <View style={[st.badge, { backgroundColor: c.panelHi }]}>
          <Ionicons name="sparkles-outline" size={30} color={c.accentFg} />
        </View>
        <Txt variant="title" style={st.centerText} accessibilityRole="header">Send photos to an AI service?</Txt>
        <Txt variant="body" tone="muted" style={st.centerText}>
          To estimate your food, Redy sends the photo to Anthropic, an AI company. Only the picture is sent, not your name
          or email, and Redy does not keep it. Estimates can be wrong, so check them before you add them.
        </Txt>
        <Txt variant="sub" tone="muted" style={st.centerText}>
          You can search or scan a barcode instead, with no photo sent. Details are in the{' '}
          <Txt
            variant="sub" tone="accent" accessibilityRole="link" style={{ textDecorationLine: 'underline' }}
            onPress={() => {
              onClose();
              // Navigate once the modal has finished sliding away
              setTimeout(() => router.push('/privacy'), 400);
            }}
          >Privacy Policy</Txt>.
        </Txt>
      </View>
      <View style={{ gap: space.sm }}>
        <Button label="Agree and continue" icon="checkmark" onPress={onAgree} />
        <Button label="Not now" variant="outline" onPress={onClose} haptic="select" />
      </View>
    </View>
  );
}

// ─── Permission ────────────────────────────────────────────────────────────────

function PermissionScreen({ mode, blocked, onAllow, onClose }: {
  mode: Exclude<CameraMode, null>; blocked: boolean; onAllow: () => void; onClose: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const copy = COPY[mode];
  return (
    <View
      style={[st.fill, {
        backgroundColor: c.bg,
        paddingTop: insets.top + space.sm,
        paddingBottom: Math.max(insets.bottom, space.lg) + space.md,
        paddingHorizontal: layout.screenPad,
      }]}
    >
      <IconButton icon="close" label="Close" onPress={onClose} />
      <View style={[st.flex, st.center, { gap: space.md, paddingHorizontal: space.sm }]}>
        <View style={[st.badge, { backgroundColor: c.panelHi }]}>
          <Ionicons name={mode === 'barcode' ? 'barcode-outline' : 'camera-outline'} size={30} color={c.accentFg} />
        </View>
        <Txt variant="title" style={st.centerText} accessibilityRole="header">{copy.ask}</Txt>
        <Txt variant="body" tone="muted" style={st.centerText}>{copy.why}</Txt>
        {blocked && (
          <Txt variant="sub" tone="warn" style={st.centerText}>
            Camera access is turned off for Redy. Turn it on in Settings, then come back.
          </Txt>
        )}
      </View>
      <View style={{ gap: space.sm }}>
        <Button
          label={blocked ? 'Open Settings' : 'Allow camera'}
          icon={blocked ? 'settings-outline' : 'camera-outline'}
          onPress={blocked ? () => { void Linking.openSettings().catch(() => {}); } : onAllow}
        />
        <Button label="Not now" variant="outline" onPress={onClose} haptic="select" />
      </View>
    </View>
  );
}

// ─── Shared camera chrome ──────────────────────────────────────────────────────

function TopBar({ title, onClose }: { title: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[st.topBar, { paddingTop: insets.top + space.sm, backgroundColor: onFeed.scrim }]}>
      <PressableScale onPress={onClose} accessibilityLabel="Close camera" style={[st.roundBtn, { backgroundColor: onFeed.panelHi }]}>
        <Ionicons name="close" size={24} color={onFeed.text} />
      </PressableScale>
      <Txt variant="heading" style={[st.flex, st.centerText, { color: onFeed.text }]} accessibilityRole="header">{title}</Txt>
      <View style={st.roundSpacer} />
    </View>
  );
}

function Bubble({ children }: { children: ReactNode }) {
  return (
    <Animated.View
      entering={FadeIn}
      accessibilityLiveRegion="polite"
      style={[st.bubble, { backgroundColor: onFeed.panel, borderColor: onFeed.line }]}
    >
      {children}
    </Animated.View>
  );
}

function FeedButton({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      accessibilityLabel={label}
      style={[st.feedBtn, primary
        ? { backgroundColor: onFeed.accent, borderColor: onFeed.accentBorder }
        : { backgroundColor: onFeed.panelHi, borderColor: onFeed.border }]}
    >
      <Txt variant="subStrong" style={{ color: primary ? onFeed.onAccent : onFeed.text }}>{label}</Txt>
    </PressableScale>
  );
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

// ─── Barcode ───────────────────────────────────────────────────────────────────

type ScanPhase = 'ready' | 'busy' | 'missing' | 'error';

function BarcodeScanner({ guest, onClose, onResult, onSearchInstead }: {
  guest: boolean; onClose: () => void; onResult: (f: FoodResult) => void; onSearchInstead: () => void;
}) {
  const insets = useSafeAreaInsets();
  const alive = useAlive();
  const lock = useRef(false);
  const [phase, setPhase] = useState<ScanPhase>('ready');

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
    setPhase(found.kind === 'missing' ? 'missing' : 'error');
  };

  const scanAgain = () => { lock.current = false; setPhase('ready'); };

  return (
    <View style={[st.fill, { backgroundColor: onFeed.bg }]}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr'] }}
        onBarcodeScanned={phase === 'ready' ? onScanned : undefined}
      />
      <TopBar title={COPY.barcode.title} onClose={onClose} />
      <View style={[st.flex, st.center, { gap: space.xxl, paddingHorizontal: layout.screenPad }]} pointerEvents="box-none">
        <View style={st.frame} pointerEvents="none" accessible={false}>
          <View style={[st.corner, st.tl, { borderColor: onFeed.accent }]} />
          <View style={[st.corner, st.tr, { borderColor: onFeed.accent }]} />
          <View style={[st.corner, st.bl, { borderColor: onFeed.accent }]} />
          <View style={[st.corner, st.br, { borderColor: onFeed.accent }]} />
        </View>
        <Bubble key={phase}>
          {phase === 'ready' && <Txt variant="sub" style={[st.centerText, { color: onFeed.text }]}>Line up the barcode inside the frame</Txt>}
          {phase === 'busy' && (
            <View style={st.busyRow}>
              <ActivityIndicator size="small" color={onFeed.accent} />
              <Txt variant="sub" style={{ color: onFeed.text }}>Looking up the product…</Txt>
            </View>
          )}
          {(phase === 'missing' || phase === 'error') && (
            <View style={{ gap: space.md }}>
              <Txt variant="sub" style={[st.centerText, { color: onFeed.text }]}>
                {phase === 'missing'
                  ? 'Product not found. Try scanning again or search for it by name.'
                  : "Couldn't reach the food database. Check your connection, then try again."}
              </Txt>
              <View style={st.btnRow}>
                <FeedButton label="Search by name" onPress={onSearchInstead} />
                <FeedButton label={phase === 'missing' ? 'Scan again' : 'Try again'} onPress={scanAgain} primary />
              </View>
            </View>
          )}
        </Bubble>
      </View>
      {guest && (
        <View style={[st.guestNote, { paddingBottom: Math.max(insets.bottom, space.lg) + space.sm }]}>
          <Bubble>
            <Txt variant="sub" style={[st.centerText, { color: onFeed.text }]}>
              Scanning works without an account. Saving a food needs a free one, and we keep the food while you sign up.
            </Txt>
          </Bubble>
        </View>
      )}
    </View>
  );
}

// ─── Photo ─────────────────────────────────────────────────────────────────────

const SHUTTER = 76;

function PhotoCapture({ onClose, onResult }: { onClose: () => void; onResult: (f: FoodResult) => void }) {
  const insets = useSafeAreaInsets();
  const alive = useAlive();
  const camera = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
    <View style={[st.fill, { backgroundColor: onFeed.bg }]}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
      <TopBar title={COPY.photo.title} onClose={onClose} />
      <View
        style={[st.flex, st.capture, { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl }]}
        pointerEvents="box-none"
      >
        {(busy || !!error) && (
          <Bubble key={busy ? 'busy' : 'error'}>
            {busy ? (
              <View style={st.busyRow}>
                <ActivityIndicator size="small" color={onFeed.accent} />
                <Txt variant="sub" style={{ color: onFeed.text }}>Estimating your food…</Txt>
              </View>
            ) : (
              <Txt variant="sub" style={[st.centerText, { color: onFeed.text }]}>{error}</Txt>
            )}
          </Bubble>
        )}
        <PressableScale
          onPress={capture}
          disabled={busy}
          accessibilityLabel="Take photo"
          style={[st.shutter, { borderColor: onFeed.text, opacity: busy ? 0.6 : 1 }]}
        >
          <View style={[st.shutterInner, { backgroundColor: onFeed.text }]}>
            {busy && <ActivityIndicator color={onFeed.onAccent} />}
          </View>
        </PressableScale>
        {!busy && <Txt variant="sub" style={[st.centerText, { color: onFeed.text }]}>Fill the frame with the food, in good light</Txt>}
      </View>
    </View>
  );
}

const CORNER = 28;

const st = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },

  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.md },
  roundBtn: { width: minHit, height: minHit, borderRadius: minHit / 2, alignItems: 'center', justifyContent: 'center' },
  roundSpacer: { width: minHit },

  frame: { width: 280, height: 176 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderWidth: 4 },
  tl: { top: 0, left: 0, borderBottomWidth: 0, borderRightWidth: 0, borderTopLeftRadius: radius.sm },
  tr: { top: 0, right: 0, borderBottomWidth: 0, borderLeftWidth: 0, borderTopRightRadius: radius.sm },
  bl: { bottom: 0, left: 0, borderTopWidth: 0, borderRightWidth: 0, borderBottomLeftRadius: radius.sm },
  br: { bottom: 0, right: 0, borderTopWidth: 0, borderLeftWidth: 0, borderBottomRightRadius: radius.sm },

  bubble: {
    alignSelf: 'stretch', borderRadius: radius.md, borderWidth: 1,
    paddingHorizontal: space.lg, paddingVertical: space.md,
  },
  busyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  btnRow: { flexDirection: 'row', gap: space.sm },
  feedBtn: {
    flex: 1, minHeight: layout.buttonMd, borderRadius: radius.md, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md,
  },
  guestNote: { paddingHorizontal: layout.screenPad },

  capture: { justifyContent: 'flex-end', alignItems: 'center', gap: space.lg, paddingHorizontal: layout.screenPad },
  shutter: {
    width: SHUTTER, height: SHUTTER, borderRadius: SHUTTER / 2, borderWidth: 4,
    alignItems: 'center', justifyContent: 'center',
  },
  shutterInner: {
    width: SHUTTER - 16, height: SHUTTER - 16, borderRadius: (SHUTTER - 16) / 2,
    alignItems: 'center', justifyContent: 'center',
  },
});
