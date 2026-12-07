/**
 * Orb3D — the Home score orb, rendered in 3D with Three.js on expo-gl.
 *
 * A living energy mesh: a glowing wireframe grid on a surface that breathes,
 * ripples and drifts; a heartbeat wave that rolls across it; sparkles riding
 * the grid's intersections; and dust that drifts off and fades. Each pillar
 * has its own two-tone gradient that slowly flows around the sphere:
 *   Recovery  blue → cyan
 *   Nutrition orange → gold
 *   Training  red → magenta
 * Switching pillars glides the colours over and makes the mesh surge briefly.
 *
 * If WebGL 2 isn't available it calls `onFail`, and the caller shows the 2D orb.
 */

import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';

const PILLAR_A = ['#3a7bff', '#ff7a1a', '#ff2b4a'];
const PILLAR_B = ['#3fe0ff', '#ffd24a', '#ff4fd8'];

// ─── Shared GLSL ───────────────────────────────────────────────────────────────

// 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT)
const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(
    i.z+vec4(0.0,i1.z,i2.z,1.0))
    +i.y+vec4(0.0,i1.y,i2.y,1.0))
    +i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

/** How far a point on the unit sphere is pushed out: slow swells, fine ripples,
 *  a heartbeat wave rolling from top to bottom, and a surge on mode change. */
const DISPLACE = /* glsl */ `
uniform float uTime;
uniform float uBeat;    // 0→1 position of the heartbeat wave (top → bottom)
uniform float uBeatAmp; // strength of the current beat
uniform float uExcite;  // 0..1 surge after switching pillars
float displace(vec3 n){
  float swell  = snoise(n*1.15 + vec3(0.0, uTime*0.16, uTime*0.07)) * (0.11 + 0.09*uExcite);
  float ripple = snoise(n*3.2  - vec3(uTime*0.32, 0.0, uTime*0.21)) * (0.032 + 0.03*uExcite);
  float wave   = exp(-pow((n.y - (1.0 - 2.0*uBeat)) * 5.0, 2.0)) * 0.065 * uBeatAmp;
  return swell + ripple + wave;
}`;

const MESH_VERT = /* glsl */ `
${NOISE}
${DISPLACE}
varying vec2 vUv;
varying vec3 vDir;
varying vec3 vNormal;
varying vec3 vView;
void main(){
  vec3 n = normalize(position);
  vec3 pos = n * (1.0 + displace(n));
  vUv = uv;
  vDir = n;
  vec4 mv = modelViewMatrix*vec4(pos,1.0);
  vView = -mv.xyz;
  vNormal = normalize(normalMatrix*n);
  gl_Position = projectionMatrix*mv;
}`;

const MESH_FRAG = /* glsl */ `
uniform float uTime;
uniform float uExcite;
uniform vec3 uA;
uniform vec3 uB;
varying vec2 vUv;
varying vec3 vDir;
varying vec3 vNormal;
varying vec3 vView;
void main(){
  // Anti-aliased grid lines (meridians + parallels)
  vec2 cells = vUv * vec2(52.0, 30.0);
  vec2 g = abs(fract(cells - 0.5) - 0.5) / fwidth(cells);
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  // Thin the crowded poles a little
  line *= mix(0.12, 1.0, smoothstep(0.03, 0.22, vUv.y) * smoothstep(0.97, 0.78, vUv.y));

  // Two-tone gradient that slowly flows around the sphere
  vec3 flow = normalize(vec3(cos(uTime*0.23), sin(uTime*0.17)*0.8, 0.55));
  float t = clamp(dot(vDir, flow)*0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uA, uB, smoothstep(0.15, 0.85, t));

  // Brighter toward the silhouette, dimmer on the far side
  float facing = abs(dot(normalize(vNormal), normalize(vView)));
  float rim = pow(1.0 - facing, 1.8);
  float side = gl_FrontFacing ? 1.0 : 0.32;
  float glow = (0.55 + rim*1.6 + uExcite*0.5) * side;

  gl_FragColor = vec4(col * glow, line * (0.85 + rim*0.3));
}`;

// Sparkles riding the grid intersections
const DOTS_VERT = /* glsl */ `
${NOISE}
${DISPLACE}
uniform float uScale;
attribute float aPhase;
varying float vTwinkle;
varying vec3 vDir;
void main(){
  vec3 n = normalize(position);
  vec3 pos = n * (1.0 + displace(n) + 0.004);
  vDir = n;
  vTwinkle = 0.35 + 0.65*pow(0.5 + 0.5*sin(uTime*2.2 + aPhase*6.2831), 3.0);
  vec4 mv = modelViewMatrix*vec4(pos,1.0);
  gl_PointSize = uScale * (5.0 + 4.0*vTwinkle) / -mv.z;
  gl_Position = projectionMatrix*mv;
}`;

// Dust drifting outward, fading as it goes
const DUST_VERT = /* glsl */ `
uniform float uTime;
uniform float uScale;
attribute float aPhase;
attribute float aSpeed;
varying float vAlpha;
varying vec3 vDir;
void main(){
  float life = fract(uTime*aSpeed + aPhase);
  vec3 n = normalize(position);
  vec3 pos = n * (1.06 + life*0.62);
  vDir = n;
  vAlpha = smoothstep(0.0, 0.15, life) * (1.0 - life) * (0.55 + 0.45*sin(uTime*3.0 + aPhase*40.0));
  vec4 mv = modelViewMatrix*vec4(pos,1.0);
  gl_PointSize = uScale * (3.0 + 3.0*(1.0 - life)) / -mv.z;
  gl_Position = projectionMatrix*mv;
}`;

const POINT_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uA;
uniform vec3 uB;
varying vec3 vDir;
#ifdef DUST
varying float vAlpha;
#else
varying float vTwinkle;
#endif
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float soft = smoothstep(0.5, 0.0, d);
  vec3 flow = normalize(vec3(cos(uTime*0.23), sin(uTime*0.17)*0.8, 0.55));
  vec3 col = mix(uA, uB, clamp(dot(vDir, flow)*0.5 + 0.5, 0.0, 1.0));
  col = mix(col, vec3(1.0), 0.35);
#ifdef DUST
  gl_FragColor = vec4(col, soft*vAlpha);
#else
  gl_FragColor = vec4(col, soft*vTwinkle);
#endif
}`;

// Faint inner glow for depth (kept soft so the score stays readable)
const CORE_VERT = /* glsl */ `
varying vec3 vNormal;
void main(){
  vNormal = normalize(normalMatrix*normal);
  gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);
}`;
const CORE_FRAG = /* glsl */ `
uniform vec3 uA;
uniform vec3 uB;
uniform float uBeatAmp;
varying vec3 vNormal;
void main(){
  float f = pow(max(dot(normalize(vNormal), vec3(0.0,0.0,1.0)), 0.0), 2.5);
  gl_FragColor = vec4(mix(uA, uB, 0.5), f * (0.26 + 0.14*uBeatAmp));
}`;

// ─── Component ─────────────────────────────────────────────────────────────────

export function Orb3D({
  size, colorIndex, active = true, onFail,
}: {
  size: number;
  /** 0 Recovery, 1 Nutrition, 2 Training. */
  colorIndex: number;
  /** Stops the render loop when the screen isn't visible (battery). */
  active?: boolean;
  onFail?: () => void;
}) {
  const target    = useRef(colorIndex);
  const excite    = useRef(0);
  const activeRef = useRef(active);
  const startLoop = useRef<(() => void) | null>(null);
  const frame     = useRef<number | null>(null);
  const cleanup   = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (target.current !== colorIndex) excite.current = 1; // surge on switch
    target.current = colorIndex;
  }, [colorIndex]);
  useEffect(() => {
    activeRef.current = active;
    if (active) startLoop.current?.();
  }, [active]);
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    cleanup.current?.();
  }, []);

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    try {
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      // three.js expects a canvas; expo-gl gives a bare context
      const canvas = {
        width: w, height: h, clientWidth: w, clientHeight: h, style: {},
        addEventListener: () => {}, removeEventListener: () => {}, getContext: () => gl,
      } as unknown as HTMLCanvasElement;

      const renderer = new THREE.WebGLRenderer({
        canvas, context: gl as unknown as WebGL2RenderingContext, antialias: true, alpha: true, premultipliedAlpha: false,
      });
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      renderer.setClearColor(0x000000, 0);

      const scene  = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 100);
      camera.position.z = 4.3;

      const colA = new THREE.Color(PILLAR_A[target.current]);
      const colB = new THREE.Color(PILLAR_B[target.current]);
      const u = {
        uTime:    { value: 0 },
        uBeat:    { value: 0 },
        uBeatAmp: { value: 0 },
        uExcite:  { value: 0 },
        uScale:   { value: h * 0.0075 }, // point sizes scale with the view's pixel size
        uA:       { value: colA },
        uB:       { value: colB },
      };
      const additive = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false } as const;

      const group = new THREE.Group();
      scene.add(group);

      // Soft inner glow
      group.add(new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 40, 40),
        new THREE.ShaderMaterial({ uniforms: u, vertexShader: CORE_VERT, fragmentShader: CORE_FRAG, ...additive }),
      ));

      // The living grid
      group.add(new THREE.Mesh(
        new THREE.SphereGeometry(1, 96, 64),
        new THREE.ShaderMaterial({
          uniforms: u, vertexShader: MESH_VERT, fragmentShader: MESH_FRAG,
          side: THREE.DoubleSide, ...additive,
        }),
      ));

      // Sparkles on a subset of grid intersections
      const sparkleGeo = new THREE.SphereGeometry(1, 44, 26);
      const sp = sparkleGeo.attributes.position;
      const keep: number[] = [];
      // (skip the poles, where every vertex of a ring sits on the same spot)
      for (let i = 0; i < sp.count; i++) {
        if (Math.abs(sp.getY(i)) < 0.96 && Math.random() < 0.28) keep.push(sp.getX(i), sp.getY(i), sp.getZ(i));
      }
      sparkleGeo.dispose();
      const dotsGeo = new THREE.BufferGeometry();
      dotsGeo.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
      dotsGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(Array.from({ length: keep.length / 3 }, () => Math.random()), 1));
      group.add(new THREE.Points(dotsGeo, new THREE.ShaderMaterial({
        uniforms: u, vertexShader: DOTS_VERT, fragmentShader: POINT_FRAG, ...additive,
      })));

      // Drifting dust
      const DUST = 420;
      const dustPos: number[] = [], dustPhase: number[] = [], dustSpeed: number[] = [];
      for (let i = 0; i < DUST; i++) {
        const v = new THREE.Vector3().randomDirection();
        dustPos.push(v.x, v.y, v.z);
        dustPhase.push(Math.random());
        dustSpeed.push(0.06 + Math.random() * 0.1);
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3));
      dustGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(dustPhase, 1));
      dustGeo.setAttribute('aSpeed', new THREE.Float32BufferAttribute(dustSpeed, 1));
      const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
        uniforms: u, vertexShader: DUST_VERT, fragmentShader: POINT_FRAG, defines: { DUST: '' }, ...additive,
      }));
      scene.add(dust);

      const wantA = new THREE.Color();
      const wantB = new THREE.Color();
      const t0 = Date.now();
      let last = t0;

      const render = () => {
        const now = Date.now();
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        const t = (now - t0) / 1000;
        u.uTime.value = t;

        // Heartbeat every ~3.6 s: a wave rolls across the mesh
        const beatT = t % 3.6;
        u.uBeat.value = Math.min(beatT / 1.4, 1);
        u.uBeatAmp.value = beatT < 1.4 ? Math.sin((beatT / 1.4) * Math.PI) : 0;

        // Surge after a pillar switch, easing back down
        excite.current = Math.max(0, excite.current - dt * 0.9);
        u.uExcite.value = excite.current * excite.current;

        // Glide to the selected pillar's colours
        wantA.set(PILLAR_A[target.current]);
        wantB.set(PILLAR_B[target.current]);
        colA.lerp(wantA, 0.07);
        colB.lerp(wantB, 0.07);

        group.scale.setScalar(1 + 0.03 * Math.sin(t * 1.1));
        group.rotation.y = t * 0.16;
        group.rotation.x = 0.12 + Math.sin(t * 0.27) * 0.1;
        group.rotation.z = Math.sin(t * 0.19) * 0.08;
        dust.rotation.y = -t * 0.05;

        renderer.render(scene, camera);
        // Native: present the frame (on web the browser does this itself)
        (gl as { endFrameEXP?: () => void }).endFrameEXP?.();
      };

      const loop = () => {
        render();
        frame.current = activeRef.current ? requestAnimationFrame(loop) : null;
      };
      startLoop.current = () => { if (frame.current === null) frame.current = requestAnimationFrame(loop); };
      startLoop.current();

      cleanup.current = () => {
        startLoop.current = null;
        scene.traverse(o => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          (m.material as THREE.Material | undefined)?.dispose();
        });
        renderer.dispose();
      };
    } catch {
      onFail?.();
    }
  };

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
    </View>
  );
}
