// Checks assets/models/body.glb against the contract in constants/muscleMap.ts.
// Run: node scripts/blender/verify_glb.mjs [path.glb]   (Node 22.18 or newer, it imports the .ts files)
// Exits with code 1 if anything the app relies on is wrong.

import { readFileSync, statSync } from 'node:fs';

import { EXERCISES } from '../../constants/exercises.ts';
import { MESH_NAMES, MUSCLE_MESHES, musclesFor } from '../../constants/muscleMap.ts';

const path = process.argv[2] ?? 'assets/models/body.glb';
const file = readFileSync(path);
if (file.toString('ascii', 0, 4) !== 'glTF') throw new Error(`${path} is not a binary glTF file`);
const jsonLength = file.readUInt32LE(12);
const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength));

const failures = [];
const fail = message => failures.push(message);

// Names: every muscle name must be a node that carries a mesh
const meshNodes = gltf.nodes.filter(n => n.mesh !== undefined);
const names = meshNodes.map(n => n.name);
const missing = MESH_NAMES.filter(n => !names.includes(n));
const extra = names.filter(n => !MESH_NAMES.includes(n));
const duplicates = names.filter((n, i) => names.indexOf(n) !== i);
if (missing.length) fail(`muscle names missing from the model: ${missing.join(', ')}`);
if (duplicates.length) fail(`duplicate node names: ${duplicates.join(', ')}`);

// Triangles, and one plain untextured material per mesh
let triangles = 0;
const perMesh = {};
const materialUse = new Map();
for (const node of meshNodes) {
  const primitives = gltf.meshes[node.mesh].primitives;
  if (primitives.length !== 1) fail(`${node.name} has ${primitives.length} primitives (several materials); the app expects one`);
  let count = 0;
  for (const p of primitives) {
    const accessor = gltf.accessors[p.indices ?? p.attributes.POSITION];
    count += accessor.count / 3;
    if (p.attributes.NORMAL === undefined) fail(`${node.name} has no normals (it would not shade smoothly)`);
    if (p.extensions?.KHR_draco_mesh_compression) fail(`${node.name} is Draco compressed`);
    materialUse.set(p.material, [...(materialUse.get(p.material) ?? []), node.name]);
  }
  perMesh[node.name] = count;
  triangles += count;
  // Transforms must be applied: the app measures meshes to frame the camera
  for (const key of ['rotation', 'scale', 'matrix']) if (node[key]) fail(`${node.name} has an unapplied ${key}`);
}
for (const [material, users] of materialUse) if (users.length > 1) fail(`material ${material} is shared by ${users.join(', ')}`);
if ((gltf.textures ?? []).length || (gltf.images ?? []).length) fail('the model contains textures');

const extensions = [...(gltf.extensionsUsed ?? []), ...(gltf.extensionsRequired ?? [])];
const draco = extensions.some(e => /draco|meshopt/i.test(e));
if (draco) fail(`compression extension present: ${extensions.join(', ')}`);

const size = statSync(path).size;
if (triangles >= 100_000) fail(`${triangles} triangles, over the 100k limit`);
if (size >= 5 * 1024 * 1024) fail(`${(size / 1048576).toFixed(2)} MB, over the 5 MB target`);

// Every exercise must light at least its primary muscles, using meshes that exist
const noGlow = [];
for (const e of EXERCISES) {
  const { primary, dim } = musclesFor(e.muscle, e.secondary);
  const lost = [...primary, ...dim].filter(n => !names.includes(n));
  if (lost.length) fail(`${e.name}: lights meshes that are not in the model: ${lost.join(', ')}`);
  if (primary.size === 0) noGlow.push(e.name);
  // A label the map does not know lights nothing, the same as a deliberate [] entry, so name it here.
  // The separator is the middle dot musclesFor splits on.
  for (const label of e.secondary.split('·').map(l => l.trim()).filter(Boolean)) {
    if (!(label in MUSCLE_MESHES)) fail(`${e.name}: secondary "${label}" is not in MUSCLE_MESHES`);
  }
}
if (noGlow.length) fail(`exercises with no primary muscle mapped: ${noGlow.join(', ')}`);

// Which side the app opens on: components/Body3D.tsx starts from behind when the middle of the
// primary muscles lies behind the middle of the whole model. Only the back should open from behind.
const zRange = list => {
  const boxes = list.map(name => gltf.accessors[gltf.meshes[meshNodes.find(n => n.name === name).mesh].primitives[0].attributes.POSITION]);
  return [Math.min(...boxes.map(b => b.min[2])), Math.max(...boxes.map(b => b.max[2]))];
};
const middle = ([a, b]) => (a + b) / 2;
const sceneMiddle = middle(zRange(names));
const opens = {};
for (const group of ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core']) {
  const meshes = [...musclesFor(group, '').primary];
  if (meshes.some(n => !names.includes(n))) continue;
  const behind = middle(zRange(meshes)) < sceneMiddle;
  opens[group] = behind ? 'back' : 'front';
  if (behind !== (group === 'Back')) fail(`${group} would open from the ${opens[group]} in the app`);
}

console.log(`file          ${path}`);
console.log(`size          ${(size / 1024).toFixed(0)} KB`);
console.log(`triangles     ${triangles}`);
console.log(`mesh nodes    ${names.length} (${MESH_NAMES.length} muscles + ${extra.length} other parts)`);
console.log(`missing       ${missing.length ? missing.join(', ') : 'none'}`);
console.log(`extra parts   ${extra.length ? extra.join(', ') : 'none'}`);
console.log(`compression   ${draco ? extensions.join(', ') : 'none (no Draco)'}`);
console.log(`exercises     ${EXERCISES.length} checked against the model`);
console.log(`opens on      ${Object.entries(opens).map(([g, side]) => `${g} ${side}`).join(', ')}`);
console.log(`largest       ${Object.entries(perMesh).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, c]) => `${n} ${c}`).join(', ')}`);
if (failures.length) {
  console.error(`\nFAILED\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('\nOK');
