/**
 * The contract between assets/models/body.glb and the 3D muscle viewer.
 *
 * The real Blender export must name its muscle meshes exactly as in MESH_NAMES
 * (one mesh object per name, no spaces or dots). Any other mesh, such as the
 * head or hands, is drawn in the unlit colour. Keep the file under about 100k
 * triangles and export without Draco compression: the viewer has no decoder.
 * Scale and origin are free, the viewer fits the model to its frame. The body
 * should stand along +Y and face +Z.
 *
 * `node scripts/make-placeholder-body.mjs` checks this file against
 * exercises.ts and writes a box-figure body.glb to test with.
 */

const lr = <T extends string>(name: T) => [`${name}_L`, `${name}_R`] as const;

export const MESH_NAMES = [
  ...lr('pec_major'), ...lr('lat'), 'trap',
  ...lr('delt_front'), ...lr('delt_side'), ...lr('delt_rear'),
  ...lr('biceps'), ...lr('triceps'), ...lr('forearm'),
  'abs', ...lr('oblique'),
  ...lr('glute'), ...lr('quad'), ...lr('hamstring'), ...lr('calf'),
] as const;

export type MeshName = (typeof MESH_NAMES)[number];

const triceps = lr('triceps');
const biceps = lr('biceps');
const forearm = lr('forearm');
const glute = lr('glute');
const calf = lr('calf');

/** Meshes for each muscle group and each `secondary` label in exercises.ts. */
export const MUSCLE_MESHES: Record<string, readonly MeshName[]> = {
  // Groups
  Chest: lr('pec_major'),
  Back: [...lr('lat'), 'trap'],
  Shoulders: [...lr('delt_front'), ...lr('delt_side'), ...lr('delt_rear')],
  Arms: [...biceps, ...triceps, ...forearm],
  Legs: [...glute, ...lr('quad'), ...lr('hamstring'), ...calf],
  Core: ['abs', ...lr('oblique')],

  // Secondary labels with a mesh of their own
  'Upper Chest': lr('pec_major'),
  Lats: lr('lat'),
  Traps: ['trap'],
  'Upper Back': ['trap'],
  'Front Delt': lr('delt_front'),
  'Rear Delt': lr('delt_rear'),
  Biceps: biceps,
  'Long Head Biceps': biceps,
  'Short Head Biceps': biceps,
  Triceps: triceps,
  'Triceps Long Head': triceps,
  'Long Head Triceps': triceps,
  'Lateral Tricep': triceps,
  'Lateral Head Triceps': triceps,
  'Medial Head Triceps': triceps,
  Forearms: forearm,
  Brachioradialis: forearm,
  Obliques: lr('oblique'),
  Glutes: glute,
  Hamstrings: lr('hamstring'),
  VMO: lr('quad'),
  Calves: calf,
  Soleus: calf,

  // Approximate: no mesh of their own, so the nearest one lights up
  Rhomboids: ['trap'],
  'Teres Major': lr('lat'),
  Brachialis: biceps,
  Hips: glute,

  // Not mapped: nothing in MESH_NAMES covers these, so nothing lights up
  'Lower Back': [],
  'External Rot': [],
  'Hip Flexors': [],
  Adductors: [],
  Groin: [],
  TFL: [],
};

/** Mesh names to light for an exercise: its primary group, then its secondary labels. */
export function musclesFor(muscle: string, secondary: string) {
  const primary = new Set<string>(MUSCLE_MESHES[muscle]);
  const dim = new Set<string>(
    secondary.split('·').flatMap(label => MUSCLE_MESHES[label.trim()] ?? []).filter(name => !primary.has(name)),
  );
  return { primary, dim };
}
