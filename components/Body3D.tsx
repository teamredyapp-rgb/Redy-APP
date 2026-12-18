/* eslint-disable react/no-unknown-property -- three.js elements take their own props */
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import { Asset } from 'expo-asset';
import { useIsFocused } from 'expo-router';
import { Component, Suspense, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import {
  Box3, Color, CustomBlending, OneMinusSrcAlphaFactor, SRGBColorSpace, Vector3, ZeroFactor,
  type Group, type Material, type Mesh, type MeshStandardMaterial,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { MiniBody } from '@/components/MiniBody';
import { musclesFor } from '@/constants/muscleMap';
import { useTheme } from '@/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro gives an asset's id through require; there is no .glb module type to import
const asset: number = require('../assets/models/body.glb');
// On a phone the loader takes Metro's asset id as it is; the browser preview needs its URL
const BODY = Platform.OS === 'web' ? Asset.fromModule(asset).uri : (asset as unknown as string);

const BLACK = new Color(0);

/** The picture's height in points. On a short phone it shrinks, so the facts under it still fit on the first screen. */
const HEIGHT = 300;
/** Half of what the camera below sees, top to bottom, at the model's distance. */
const HALF_VIEW = 5 * Math.tan((14 * Math.PI) / 180);
/** How much of the picture's height fades out at the top and at the bottom. The lit muscles are framed to stay clear of both. */
const FADE = 0.14;
/** At the bottom edge the feet keep this much, so they dim instead of vanishing. A body cut off by the frame fades out fully. */
const FEET = 0.5;

const FADE_VERTEX = `
varying float up;
void main() {
  up = position.y * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
const fadeFragment = (floor: number) => `
varying float up;
void main() {
  float keep = smoothstep(0.0, ${FADE}, 1.0 - up) * mix(${floor.toFixed(2)}, 1.0, smoothstep(0.0, ${FADE}, up));
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - keep);
}`;

/** A theme colour as an opaque three.js colour; a see-through one is flattened onto the background. */
function solid(css: string, bg: string) {
  const m = /^rgba\((.+),\s*([\d.]+)\)$/.exec(css);
  if (!m) return new Color(css);
  const [r, g, b] = m[1].split(',').map(v => Number(v) / 255);
  const a = Number(m[2]);
  const under = new Color(bg).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  return new Color().setRGB(under.r + (r - under.r) * a, under.g + (g - under.g) * a, under.b + (b - under.b) * a, SRGBColorSpace);
}

interface Spin { y: number; touched: boolean }
interface Shades { on: Color; dim: Color; off: Color }

interface ModelProps {
  primary: Set<string>;
  dim: Set<string>;
  shades: Shades;
  spinRef: RefObject<Spin>;
  autoTurn: boolean;
}

// Runs inside the Canvas, where the app's React context (theme) is not available: everything comes in as props.
function Model({ primary, dim, shades, spinRef, autoTurn }: ModelProps) {
  const gltf = useLoader(GLTFLoader, BODY);
  const group = useRef<Group>(null);

  const { scene, parts, scale, fromBehind, offset, feet } = useMemo(() => {
    // A copy per viewer: the loaded scene is cached and shared, and two exercise
    // screens can be open at once, so moving or colouring it would leak between them.
    const scene = gltf.scene.clone(true);
    const parts: { mesh: Mesh; lit: boolean; dimmed: boolean }[] = [];
    const focus = new Box3();
    const main = new Box3();
    scene.traverse(o => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      // Own material per mesh, so colouring one muscle never leaks into another
      const mat = (mesh.material as Material).clone() as MeshStandardMaterial;
      mat.emissiveIntensity = 0.06; // a slight glow: any more washes out the muscle's form
      mesh.material = mat;
      // A mesh with several materials loads as a group of parts, so the name may sit on the parent
      const inSet = (set: Set<string>) => set.has(mesh.name) || set.has(mesh.parent?.name ?? '');
      const part = { mesh, lit: inSet(primary), dimmed: inSet(dim) };
      if (part.lit || part.dimmed) focus.expandByObject(mesh);
      if (part.lit) main.expandByObject(mesh);
      parts.push(part);
    });
    // Frame the worked muscles (the whole body when none are mapped), with room to turn.
    // The camera sees about 2.4 units across; this works at any export scale.
    const body = new Box3().setFromObject(scene);
    if (focus.isEmpty()) focus.copy(body);
    // Start from behind when the primary muscles sit on the back of the body
    const fromBehind = !main.isEmpty() && main.getCenter(new Vector3()).z < body.getCenter(new Vector3()).z;
    const size = focus.getSize(new Vector3());
    const scale = 2 / Math.max(size.y, Math.hypot(size.x, size.z)) / 1.2;
    const middle = focus.getCenter(new Vector3());
    // Are the feet in the picture, or does the frame cut the body off at the bottom?
    const feet = (body.min.y - middle.y) * scale > -HALF_VIEW;
    return { scene, parts, scale, fromBehind, offset: middle.multiplyScalar(-scale), feet };
  }, [gltf, primary, dim]);

  useLayoutEffect(() => {
    for (const { mesh, lit, dimmed } of parts) {
      const mat = mesh.material as MeshStandardMaterial;
      mat.color.copy(lit ? shades.on : dimmed ? shades.dim : shades.off);
      mat.emissive?.copy(lit ? shades.on : BLACK);
    }
  }, [parts, shades]);

  useFrame((_, dt) => {
    if (autoTurn && !spinRef.current.touched) spinRef.current.y += dt * 0.5;
    group.current?.rotation.set(0, spinRef.current.y, 0);
  });

  return (
    <>
      <group ref={group}>
        <group rotation-y={fromBehind ? Math.PI : 0}>
          <primitive object={scene} scale={scale} position={offset} />
        </group>
      </group>
      {/* Drawn last over the whole picture: it scales what is there, colour and alpha alike, so the body
          fades into whatever is behind the canvas instead of into a flat colour */}
      <mesh frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={FADE_VERTEX}
          fragmentShader={fadeFragment(feet ? FEET : 0)}
          transparent
          depthTest={false}
          blending={CustomBlending}
          blendSrc={ZeroFactor}
          blendDst={OneMinusSrcAlphaFactor}
          blendSrcAlpha={ZeroFactor}
          blendDstAlpha={OneMinusSrcAlphaFactor}
        />
      </mesh>
    </>
  );
}

/** Shows the fallback when the model fails to load or the 3D view can't start. */
class LoadGuard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

interface Props {
  muscle: string;
  /** The exercise's `secondary` string, e.g. 'Triceps · Front Delt'. */
  secondary: string;
}

/**
 * A 3D body with the worked muscles lit: the primary group in the meter colour,
 * the secondary ones dimmer. Drag sideways to turn it. Falls back to the flat
 * MiniBody when the model fails to load.
 */
export function Body3D({ muscle, secondary }: Props) {
  const { c, scheme } = useTheme();
  const window = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  // A screen pushed on top keeps this one mounted: stop drawing while it can't be seen
  const focused = useIsFocused();
  const spin = useRef<Spin>({ y: 0, touched: false });

  const shades = useMemo(() => {
    const on = new Color(c.meterOn);
    const off = solid(scheme === 'dark' ? c.textMuted : c.meterOff, c.bg); // clay grey: meterOff is near black on dark
    return { on, off, dim: off.clone().lerp(on, 0.5) };
  }, [c, scheme]);
  const { primary, dim } = useMemo(() => musclesFor(muscle, secondary), [muscle, secondary]);

  // The handlers run on a gesture, never during render, so reading the ref in them is safe
  /* eslint-disable react-hooks/refs */
  const drag = useMemo(() => Gesture.Pan()
    .runOnJS(true) // the rotation lives in a JS ref that the render loop reads
    .maxPointers(1)
    .activeOffsetX([-8, 8])
    .failOffsetY([-16, 16]) // a vertical drag still scrolls the page
    .onBegin(() => { spin.current.touched = true; })
    .onChange(e => { spin.current.y += e.changeX * 0.012; }), []);
  /* eslint-enable react-hooks/refs */

  return (
    <LoadGuard fallback={<MiniBody muscle={muscle} size="large" />}>
      {/* touchAction is for the browser preview: without it a finger on the body cannot scroll the page there */}
      <GestureDetector gesture={drag} touchAction="pan-y">
        <View
          style={[styles.frame, { height: Math.min(HEIGHT, Math.round(window.height * 0.35)) }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Body diagram, ${muscle.toLowerCase()} highlighted`}
        >
          {/* The canvas takes no touches itself, so the drag above gets them all */}
          <View style={styles.canvas}>
            <Canvas flat frameloop={focused ? 'always' : 'never'} camera={{ position: [0, 0, 5], fov: 28 }}>
              {/* Little flat light, so the shadows between the muscles show: a key from above, a soft fill, two rims */}
              <ambientLight intensity={0.5} />
              <directionalLight position={[1.5, 4, 3]} intensity={2} />
              <directionalLight position={[-3, 0.5, 3]} intensity={0.4} />
              <directionalLight position={[-4, 2, -2]} intensity={1.3} />
              <directionalLight position={[4, 1, -2]} intensity={1} />
              {/* Its own boundary: without it the wait for the model goes up to the route and blanks the whole screen */}
              <Suspense fallback={null}>
                <Model primary={primary} dim={dim} shades={shades} spinRef={spin} autoTurn={!reduceMotion} />
              </Suspense>
            </Canvas>
          </View>
        </View>
      </GestureDetector>
    </LoadGuard>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: 'stretch' },
  canvas: { flex: 1, pointerEvents: 'none' },
});
