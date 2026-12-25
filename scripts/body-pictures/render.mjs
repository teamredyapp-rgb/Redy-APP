// Draws the body pictures the app shows, from assets/models/body.glb.
//   node scripts/body-pictures/render.mjs             everything
//   node scripts/body-pictures/render.mjs front legs  only these views
//
// A view is the body from one side. It is saved as one grey picture plus, for every muscle you can
// see from there, that muscle alone in each colour. components/BodyArt.tsx stacks them, so any
// workout can be shown without drawing it first. Writes assets/body/ and constants/bodyPictures.ts.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OUT = resolve('assets', 'body');
const LIST = resolve('constants', 'bodyPictures.ts');

// main and help: which muscles a lift trains. few, some, lots and most: how many sets a muscle got.
// `most` is the same lime as `main`.
const COLOURS = { main: '#C6FF3D', help: '#8F70FF', few: '#5F3FD0', some: '#B455F0', lots: '#FF6B57' };
const WHICH = ['main', 'help'];
const ALL = Object.keys(COLOURS);
/** For a body that only ever shows how many sets each muscle got. */
const SETS = ['main', 'few', 'some', 'lots'];

// Muscles, and the mesh in body.glb each one is. The two heads of the chest are one mesh, split by a line in the shader.
const PART = {
  chestUp: 'pec_major', chestLow: 'pec_major', frontDelt: 'delt_front', sideDelt: 'delt_side', rearDelt: 'delt_rear',
  biceps: 'biceps', triceps: 'triceps', forearm: 'forearm', traps: 'trap', lats: 'lat', abs: 'abs', obliques: 'oblique',
  glutes: 'glute', quads: 'quad', hams: 'hamstring', calves: 'calf',
};

// turn: degrees the body is turned. y: height the camera looks at, span: how much of the body fits, both as a share of its height.
// noArms: leave out the arms, which would only hang into the corners of a picture of the legs.
const VIEWS = {
  front: { y: 0.765, span: 0.33, colours: ALL },
  chest: { turn: -8, y: 0.765, span: 0.33, colours: WHICH },
  back: { turn: 180, y: 0.755, span: 0.36, colours: ALL },
  backBiceps: { turn: 188, y: 0.755, span: 0.36, colours: WHICH },
  legs: { turn: 18, y: 0.31, span: 0.56, noArms: true, colours: ALL },
  legsBack: { turn: 196, y: 0.40, span: 0.44, noArms: true, colours: ALL },
  // The two sides of the legs next to each other, for a lift's own page
  pairFront: { turn: -12, y: 0.385, span: 0.56, noArms: true, colours: ALL },
  pairBack: { turn: 194, y: 0.385, span: 0.56, noArms: true, colours: ALL },
  upper: { turn: -20, y: 0.765, span: 0.37, colours: ALL },
  shoulder: { turn: 48, x: -0.05, y: 0.785, span: 0.29, colours: WHICH },
  press: { turn: 30, x: -0.05, y: 0.785, span: 0.28, colours: WHICH },
  lateral: { turn: 62, x: -0.03, y: 0.785, span: 0.27, colours: WHICH },
  triceps: { turn: 128, x: 0.05, y: 0.735, span: 0.32, colours: WHICH },
  biceps: { turn: -30, x: 0.09, y: 0.715, span: 0.30, colours: WHICH },
  squat: { turn: -14, y: 0.37, span: 0.42, noArms: true, colours: WHICH },
  core: { turn: -12, y: 0.655, span: 0.33, colours: ALL },
  calves: { turn: 162, y: 0.17, span: 0.36, colours: WHICH },
  // The whole body, for a month or a year of training. Muscles are small on it, so small ones count too.
  whole: { turn: 12, y: 0.46, span: 1.0, w: 1100, h: 1640, least: 0.0002, colours: SETS },
  // The same with the head on, smaller, for the two sides next to each other
  manFront: { turn: 14, y: 0.5, span: 1.06, w: 780, h: 1056, head: true, least: 0.0002, colours: SETS },
  manBack: { turn: 194, y: 0.5, span: 1.06, w: 780, h: 1056, head: true, least: 0.0002, colours: SETS },
};
// The whole man, head on, for the level-up screen
const FIGURE = { turn: 14, y: 0.5, span: 1.06, w: 1300, h: 1760, rim: '#E9FFC0', head: true };

const SIZE = 1080;
const want = process.argv.slice(2);
const views = Object.entries(VIEWS).filter(([n]) => !want.length || want.includes(n));
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); });
page.on('pageerror', e => console.log(e.message));
await page.route('http://body.local/**', route => {
  const path = new URL(route.request().url()).pathname;
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/three/build/three.module.js"}}</script><body></body>' });
  const file = path.startsWith('/three/') ? resolve('node_modules', 'three', path.slice(7)) : resolve('assets', path.slice(1));
  if (!existsSync(file)) return route.fulfill({ status: 404 });
  return route.fulfill({ contentType: file.endsWith('.js') ? 'text/javascript' : 'model/gltf-binary', body: readFileSync(file) });
});
await page.goto('http://body.local/');
await page.evaluate(async () => {
  const THREE = await import('three');
  const { GLTFLoader } = await import('/three/examples/jsm/loaders/GLTFLoader.js');
  const gltf = await new GLTFLoader().loadAsync('/models/body.glb');

  // How far each point is from the rim of its own muscle, so colour can fade out there and the grey seam stays.
  const rimDistance = geo => {
    const p = geo.attributes.position, ix = geo.index?.array ?? [...Array(p.count).keys()], key = new Map(), id = [];
    for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(5)).join(); if (!key.has(k)) key.set(k, i); id.push(key.get(k)); }
    const edges = new Map();
    for (let i = 0; i < ix.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = id[ix[i + a]], v = id[ix[i + b]], k = u < v ? u + '_' + v : v + '_' + u; edges.set(k, (edges.get(k) ?? 0) + 1); }
    const rim = new Set(); for (const [k, n] of edges) if (n === 1) k.split('_').forEach(v => rim.add(+v));
    const pts = [...rim].map(i => [p.getX(i), p.getY(i), p.getZ(i)]), d = new Float32Array(p.count).fill(1);
    for (let i = 0; i < p.count; i++) for (const [x, y, z] of pts) { const e = Math.hypot(p.getX(i) - x, p.getY(i) - y, p.getZ(i) - z); if (e < d[i]) d[i] = e; }
    return new THREE.BufferAttribute(d, 1);
  };
  const box = new THREE.Box3();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => {
    if (!o.isMesh || o.name === 'view_anchor') return;
    box.expandByObject(o);
    if (o.name !== 'body') o.geometry.setAttribute('aRim', rimDistance(o.geometry));
  });
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NoToneMapping;

  // only: draw nothing but this muscle, in this colour, with everything in front of it cut out
  const draw = ({ turn = 0, x = 0, y, span, w, h, rim = '#ffffff', head = false, noArms = false }, only) => {
    renderer.setSize(w, h);
    const scene = new THREE.Scene(), model = gltf.scene.clone(true), made = [];
    model.traverse(o => {
      if (!o.isMesh) return;
      if (o.name === 'view_anchor') { o.visible = false; return; }
      const part = o.name.replace(/_[LR]$/, ''), body = part === 'body', chest = part === 'pec_major';
      const lit = !!only && only.mesh === part;
      const m = o.material = o.material.clone(); made.push(m);
      m.color.set('#4c4c51'); m.roughness = 0.62; m.transparent = true; m.side = THREE.FrontSide;
      if (only && !lit) m.blending = THREE.NoBlending;
      const c = new THREE.Color(only?.colour ?? '#000');
      const uni = {
        uPaint: { value: c }, uChest: { value: chest ? 1 : 0 }, uHead: { value: head ? 1 : 0 }, uArms: { value: noArms ? 0 : 1 },
        uOn: { value: new THREE.Vector2(lit && only.name !== 'chestLow' ? 1 : 0, lit && only.name !== 'chestUp' ? 1 : 0) },
        uLayer: { value: only ? (lit ? 1 : 2) : 0 },
      };
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, uni);
        s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${body ? '' : 'attribute float aRim;'}\nvarying float vRim; varying vec3 vAt;`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>\nvAt = position; vRim = ${body ? '0.0' : 'aRim'};`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRim; varying vec3 vAt; uniform vec3 uPaint; uniform vec2 uOn; uniform float uChest, uHead, uLayer, uArms;')
          .replace('#include <opaque_fragment>', `
            // Chest: the groove between the two heads runs from the breastbone down and out to the arm, slightly curved
            float ax = abs(vAt.x), line = vAt.y - (1.438 - 0.06 * ax - 1.25 * ax * ax);
            float upper = uChest > 0.5 ? smoothstep(-0.003, 0.003, line) : 1.0;
            float seam = uChest > 0.5 ? smoothstep(0.0, 0.008, abs(line)) : 1.0;
            float on = mix(uOn.y, uOn.x, upper) * smoothstep(0.0005, 0.009, vRim);
            // Keep every crease: the paint takes its light and dark from the grey body under it
            float crease = pow(clamp(dot(vColor.rgb, vec3(0.3333)), 0.0, 1.0), 2.2) * mix(0.62, 1.0, seam);
            float lit = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)) / 0.074 / max(0.25, dot(vColor.rgb, vec3(0.3333)));
            float k = smoothstep(-0.35, 1.70, lit) * crease;
            vec3 deep = pow(uPaint, vec3(1.45)) * 0.17;
            vec3 col = mix(deep, uPaint * 1.04, k) + (uPaint * 0.16 + 0.03) * smoothstep(1.7, 3.2, lit) * crease;
            // The workout pictures fade out above the neck. With the head on, it falls into shadow.
            float neck = 1.0 - smoothstep(1.505, 1.588, vAt.y);
            if (uHead > 0.5) outgoingLight *= mix(1.0, 0.55, smoothstep(1.50, 1.60, vAt.y)); else diffuseColor.a *= neck;
            if (uLayer > 0.5) { outgoingLight = col * (uHead > 0.5 ? mix(1.0, 0.55, smoothstep(1.50, 1.60, vAt.y)) : 1.0); diffuseColor.a = uLayer > 1.5 ? 0.0 : on * 0.95 * (uHead > 0.5 ? 1.0 : neck); }
            if (uArms < 0.5 && abs(vAt.x) > 0.27) discard;
            #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => (body ? 'b' : 'm') + part;
    });
    const pivot = new THREE.Group(); model.position.set(-mid.x, 0, -mid.z); pivot.add(model);
    pivot.rotation.y = turn * Math.PI / 180; scene.add(pivot);
    scene.add(new THREE.AmbientLight(0xffffff, 0.26));
    for (const [lx, ly, lz, p, c] of [[1.6, 4.0, 2.4, 2.5, '#ffffff'], [-3, 0.5, 3, 0.35, '#ffffff'], [-4, 2, -2, 3.0, rim], [4, 1.4, -2, 2.6, rim]]) {
      const l = new THREE.DirectionalLight(c, p); l.position.set(lx, ly, lz); scene.add(l);
    }
    const seen = size.y * span, fov = 22, z = seen / 2 / Math.tan(fov * Math.PI / 360);
    const camera = new THREE.PerspectiveCamera(fov, w / h, 0.05, 100), cy = box.min.y + size.y * y;
    camera.position.set(x * size.y, cy, z); camera.lookAt(x * size.y, cy, 0);
    renderer.render(scene, camera);
    made.forEach(m => m.dispose());
  };

  const flat = document.createElement('canvas'), cut = document.createElement('canvas');
  /** Draws, brightens a little (as in the design) and trims to what is there. Null when nothing can be seen. */
  window.shoot = (view, only, { quality, filter, trim, least = 0.0009 }) => {
    draw(view, only);
    const { w, h } = view;
    flat.width = w; flat.height = h;
    const ctx = flat.getContext('2d', { willReadFrequently: true });
    ctx.filter = filter; ctx.drawImage(renderer.domElement, 0, 0);
    let x0 = 0, y0 = 0, x1 = w, y1 = h;
    if (trim) {
      const { data } = ctx.getImageData(0, 0, w, h); let seen = 0;
      x0 = w; y0 = h; x1 = 0; y1 = 0;
      for (let i = 3, n = 0; i < data.length; i += 4, n++) if (data[i] > 8) {
        const px = n % w, py = (n / w) | 0; seen++;
        if (px < x0) x0 = px; if (px >= x1) x1 = px + 1; if (py < y0) y0 = py; if (py >= y1) y1 = py + 1;
      }
      if (seen < w * h * least) return null;
    }
    cut.width = x1 - x0; cut.height = y1 - y0;
    cut.getContext('2d').drawImage(flat, -x0, -y0);
    return { url: cut.toDataURL('image/webp', quality), box: [x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h].map(v => Math.round(v * 10000) / 10000) };
  };
});

const saved = new Set();
const save = (name, url) => { saved.add(name + '.webp'); writeFileSync(join(OUT, name + '.webp'), Buffer.from(url.split(',')[1], 'base64')); };
const FILTER = 'contrast(1.06) brightness(1.08)';
const boxes = {};
for (const [name, { colours, ...v }] of views) {
  const view = { w: SIZE, h: SIZE, ...v };
  save(name, (await page.evaluate(([a, o]) => window.shoot(a, null, o), [view, { quality: 0.82, filter: FILTER, trim: false }])).url);
  boxes[name] = {};
  for (const [part, mesh] of Object.entries(PART)) for (const colour of colours) {
    if (colour !== colours[0] && !boxes[name][part]) break;
    const shot = await page.evaluate(([a, b, o]) => window.shoot(a, b, o), [view, { name: part, mesh, colour: COLOURS[colour] }, { quality: 0.72, filter: FILTER, trim: true, least: view.least }]);
    if (!shot) break;
    boxes[name][part] = shot.box;
    save(`${name}-${part}-${colour}`, shot.url);
  }
  console.log(name, Object.keys(boxes[name]).join(' '));
}
if (!want.length) {
  save('figure', (await page.evaluate(([a, o]) => window.shoot(a, null, o), [FIGURE, { quality: 0.88, filter: 'contrast(1.06) brightness(1.1)', trim: false }])).url);
  const lines = Object.entries(boxes).map(([view, parts]) => `  ${view}: {
    base: require('@/assets/body/${view}.webp'),
    aspect: ${VIEWS[view].w ? `${VIEWS[view].w} / ${VIEWS[view].h}` : 1},
    parts: {
${Object.entries(parts).map(([part, b]) => `      ${part}: { box: [${b.join(', ')}], ${VIEWS[view].colours.map(c => `${c}: require('@/assets/body/${view}-${part}-${c}.webp')`).join(', ')} },`).join('\n')}
    },
  },`);
  writeFileSync(LIST, `/** Made by scripts/body-pictures/render.mjs. Do not edit by hand. */
/* eslint-disable @typescript-eslint/no-require-imports */

/** \`few\` to \`lots\` are how many sets a muscle got. The most is \`main\`. */
export type BodyColour = ${ALL.map(c => `'${c}'`).join(' | ')};
export type BodyPart = ${Object.keys(PART).map(p => `'${p}'`).join(' | ')};
/** Where the muscle sits in the picture, as shares of its width and height: left, top, width, height. */
type Layer = { box: readonly [number, number, number, number] } & Partial<Record<BodyColour, number>>;
/** \`aspect\` is the picture's width over its height. */
type View = { base: number; aspect: number; parts: Partial<Record<BodyPart, Layer>> };

export const FIGURE: number = require('@/assets/body/figure.webp');

export const BODY_VIEWS = {
${lines.join('\n')}
} satisfies Record<string, View>;

export type BodyView = keyof typeof BODY_VIEWS;
`);
  // Pictures from an earlier run that are no longer made
  for (const f of readdirSync(OUT)) if (!saved.has(f)) rmSync(join(OUT, f));
}
await browser.close();
const files = readdirSync(OUT);
console.log(files.length, 'pictures');
