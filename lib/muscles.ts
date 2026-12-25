/**
 * Which muscles a lift or a whole workout trains, in the parts the body pictures
 * are cut into (constants/bodyPictures.ts), and the side of the body that shows them best.
 *
 * Lifts are matched by name, so a lift you made yourself lights up like a built-in one.
 */

import type { BodyColour, BodyPart, BodyView } from '@/constants/bodyPictures';

export type BodyColours = Partial<Record<BodyPart, BodyColour>>;
export interface BodyLook { view: BodyView; colours: BodyColours }

export interface LiftMuscles {
  main: BodyPart[];
  /** From the one that helps most to the one that helps least. */
  help: BodyPart[];
  /** Works a little. Only shown where a lift has the screen to itself. */
  little?: BodyPart[];
  view: BodyView;
}
interface Rule extends LiftMuscles { name: RegExp }

const CHEST: BodyPart[] = ['chestUp', 'chestLow'];
const ANY = /./;

/** First match wins. The last rule of each group takes everything else. */
const RULES: Record<string, Rule[]> = {
  Chest: [
    { name: /incline/i, main: ['chestUp'], help: ['frontDelt', 'chestLow', 'triceps'], little: ['sideDelt'], view: 'front' },
    { name: /fly|pec deck|crossover/i, main: CHEST, help: ['frontDelt'], view: 'front' },
    { name: ANY, main: CHEST, help: ['frontDelt', 'triceps'], little: ['sideDelt'], view: 'front' },
  ],
  Back: [
    { name: /shrug/i, main: ['traps'], help: ['rearDelt'], view: 'back' },
    { name: /face pull|pull-apart/i, main: ['rearDelt'], help: ['traps'], view: 'back' },
    { name: /deadlift|rack pull|good morning/i, main: ['lats'], help: ['traps', 'glutes', 'hams'], view: 'back' },
    { name: ANY, main: ['lats'], help: ['traps', 'rearDelt', 'biceps'], view: 'back' },
  ],
  Shoulders: [
    { name: /rear|face pull|bent-over/i, main: ['rearDelt'], help: ['traps'], view: 'back' },
    { name: /lateral|upright|high pull/i, main: ['sideDelt'], help: ['frontDelt', 'traps'], view: 'lateral' },
    { name: /front raise/i, main: ['frontDelt'], help: ['sideDelt', 'chestUp'], view: 'press' },
    { name: ANY, main: ['frontDelt'], help: ['sideDelt', 'triceps', 'chestUp'], view: 'press' },
  ],
  Arms: [
    { name: /wrist/i, main: ['forearm'], help: [], view: 'biceps' },
    { name: /curl/i, main: ['biceps'], help: ['forearm'], view: 'biceps' },
    { name: /close.grip|diamond|dip|jm press/i, main: ['triceps'], help: [...CHEST, 'frontDelt'], view: 'triceps' },
    { name: /tricep|skull|kickback|tate|extension|pushdown/i, main: ['triceps'], help: ['forearm'], view: 'triceps' },
    { name: ANY, main: ['biceps', 'triceps'], help: ['forearm'], view: 'biceps' },
  ],
  Legs: [
    { name: /calf/i, main: ['calves'], help: [], view: 'calves' },
    { name: /adductor|adduction/i, main: [], help: ['quads', 'hams'], view: 'legs' },
    { name: /leg curl|romanian|rdl|stiff|nordic|glute-ham|hamstring/i, main: ['hams'], help: ['glutes'], view: 'legsBack' },
    { name: /hip thrust|glute|kickback|abduct|bridge/i, main: ['glutes'], help: ['hams'], view: 'legsBack' },
    { name: /deadlift/i, main: ['glutes', 'hams'], help: ['quads', 'traps'], view: 'legsBack' },
    { name: /extension|sissy/i, main: ['quads'], help: [], view: 'squat' },
    { name: ANY, main: ['quads'], help: ['glutes', 'hams', 'calves'], view: 'squat' },
  ],
  Core: [
    { name: /twist|side plank|rotation|woodchop|suitcase|oblique/i, main: ['obliques'], help: ['abs'], view: 'core' },
    { name: ANY, main: ['abs'], help: ['obliques'], view: 'core' },
  ],
};

/** Older custom lifts were saved under one muscle instead of a group. */
const GROUP_OF: Record<string, string> = {
  Biceps: 'Arms', Triceps: 'Arms', Forearms: 'Arms', Glutes: 'Legs', Quads: 'Legs', Hamstrings: 'Legs', Calves: 'Legs',
};

/** The muscle group a lift belongs to: Chest, Back, Shoulders, Arms, Legs or Core. */
export const liftGroup = (muscle: string) => GROUP_OF[muscle] ?? muscle;

export interface NamedLift { name: string; muscle: string }

export function liftMuscles({ name, muscle }: NamedLift): LiftMuscles {
  const rules = RULES[liftGroup(muscle)] ?? RULES.Core;
  return rules.find(r => r.name.test(name)) ?? rules[rules.length - 1];
}

const paint = (parts: readonly BodyPart[], colour: BodyColour, into: BodyColours) => {
  for (const p of parts) into[p] ??= colour;
};

/** One lift: what it trains in lime, what helps in violet. */
export function liftLook(lift: NamedLift): BodyLook {
  const { main, help, view } = liftMuscles(lift);
  const colours: BodyColours = {};
  paint(main, 'main', colours);
  paint(help, 'help', colours);
  return { view, colours };
}

// ─── One lift, muscle by muscle ────────────────────────────────────────────────

/** How hard a muscle works, or how many sets it got, from most to least. */
export const HEAT: Record<'main' | 'lots' | 'some' | 'few', string> = { main: '#C6FF3D', lots: '#FF6B57', some: '#B455F0', few: '#5F3FD0' };

const PART_WORD: Record<BodyPart, string> = {
  chestUp: 'Upper chest', chestLow: 'Lower chest', frontDelt: 'Front delts', sideDelt: 'Side delts', rearDelt: 'Rear delts',
  biceps: 'Biceps', triceps: 'Triceps', forearm: 'Forearms', traps: 'Traps', lats: 'Back', abs: 'Abs', obliques: 'Obliques',
  glutes: 'Glutes', quads: 'Quads', hams: 'Hamstrings', calves: 'Calves',
};

/** Muscles that work as one share a colour and a place in the key. */
const TOGETHER: readonly (readonly BodyPart[])[] = [CHEST, ['hams', 'calves']];

/** A lift on its own: every muscle in the colour of how hard it works, and the key to go with it. */
export function gradedLook(lift: NamedLift): BodyLook & { key: { color: string; label: string }[] } {
  const { main, help, little = [], view } = liftMuscles(lift);
  const colours: BodyColours = {};
  const key: { color: string; label: string }[] = [];
  const add = (parts: readonly BodyPart[], step: keyof typeof HEAT) => {
    if (parts.length === 0) return;
    paint(parts, step, colours);
    const label = parts.length === 2 && parts[0] === 'chestUp'
      ? 'Chest, upper and lower'
      : parts.map((p, i) => (i ? PART_WORD[p].toLowerCase() : PART_WORD[p])).join(', ');
    key.push({ color: HEAT[step], label });
  };
  const inGroups = (parts: readonly BodyPart[]) => {
    const groups: BodyPart[][] = [];
    for (const p of parts) {
      const mates = TOGETHER.find(t => t.includes(p));
      const group = mates && groups.find(g => mates.includes(g[0]));
      if (group) group.push(p); else groups.push([p]);
    }
    return groups;
  };
  add(main, 'main');
  const helpers = inGroups(help);
  helpers.forEach((parts, i) => add(parts, i === 0 ? 'lots' : i === 1 && helpers.length > 2 ? 'some' : i === 1 && little.length > 0 ? 'some' : 'few'));
  add(little, 'few');
  return { view: HEAT_VIEW[view] ?? view, colours, key };
}

/** A muscle group on its own, as on the "New lift" form. */
export function groupLook(muscle: string): BodyLook {
  switch (muscle) {
    case 'Shoulders': return { view: 'shoulder', colours: { frontDelt: 'main', sideDelt: 'main', rearDelt: 'main', traps: 'help', triceps: 'help' } };
    case 'Legs': return { view: 'legs', colours: { quads: 'main', calves: 'main', hams: 'help', glutes: 'help' } };
    default: return liftLook({ name: '', muscle });
  }
}

// ─── Whole workouts ────────────────────────────────────────────────────────────

type Area = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'legs' | 'core';

const AREA: Record<BodyPart, Area> = {
  chestUp: 'chest', chestLow: 'chest', lats: 'back', traps: 'back',
  frontDelt: 'shoulders', sideDelt: 'shoulders', rearDelt: 'shoulders',
  biceps: 'biceps', forearm: 'biceps', triceps: 'triceps',
  quads: 'legs', hams: 'legs', glutes: 'legs', calves: 'legs', abs: 'core', obliques: 'core',
};

/** A workout's name says what it is for, better than counting its lifts does. */
const NAMED: [RegExp, Area[]][] = [
  [/chest/i, ['chest']], [/back/i, ['back']], [/shoulder|delt/i, ['shoulders']],
  [/bicep/i, ['biceps']], [/tricep/i, ['triceps']], [/\barms?\b/i, ['biceps', 'triceps']],
  [/\blegs?\b|glute|quad|lower/i, ['legs']], [/\bcore\b|\babs?\b/i, ['core']],
  [/\bpush\b/i, ['chest']], [/\bpull\b/i, ['back']], [/\bupper\b/i, ['shoulders', 'biceps', 'triceps']],
];

function viewFor(areas: Set<Area>, main: Set<BodyPart>): BodyView {
  if (areas.has('legs')) return main.has('quads') || !(main.has('hams') || main.has('glutes')) ? 'legs' : 'legsBack';
  if (areas.has('chest')) return areas.size === 1 ? 'front' : areas.has('triceps') && areas.size === 2 ? 'chest' : 'upper';
  if (areas.has('back')) return areas.has('biceps') && areas.size === 2 ? 'backBiceps' : 'back';
  if (areas.size > 1) return 'upper';
  if (areas.has('shoulders')) return 'shoulder';
  if (areas.has('biceps')) return 'biceps';
  if (areas.has('triceps')) return 'triceps';
  return 'core';
}

export interface WorkoutLook extends BodyLook {
  /** In words, for the key under a workout's name. */
  mainWords: string;
  helpWords: string;
}

/** A workout: what it is for in lime, everything else it touches in violet. */
export function workoutLook(name: string, lifts: readonly NamedLift[]): WorkoutLook {
  const each = lifts.map(liftMuscles);
  const count = new Map<Area, number>();
  for (const { main } of each) {
    for (const area of new Set(main.map(p => AREA[p]))) count.set(area, (count.get(area) ?? 0) + 1);
  }

  let areas = new Set(NAMED.filter(([word]) => word.test(name)).flatMap(([, list]) => list).filter(a => count.has(a)));
  if (areas.size === 0) {
    // The area with the most lifts; the first one trained wins a tie
    let lead: Area | null = null;
    for (const [area, n] of count) if (lead === null || n > count.get(lead)!) lead = area;
    areas = new Set(lead ? [lead] : []);
  }

  const trained = new Set(each.flatMap(m => m.main));
  let main = [...trained].filter(p => areas.has(AREA[p]));
  // Seen from the front, a leg day is its quads and calves. The back of the leg shows through as help.
  if (areas.has('legs') && trained.has('quads')) main = main.filter(p => p !== 'hams' && p !== 'glutes');

  const others = [...trained].filter(p => !main.includes(p));
  const colours: BodyColours = {};
  paint(main, 'main', colours);
  paint(others, 'help', colours);
  paint(each.flatMap(m => m.help), 'help', colours);

  return {
    view: viewFor(areas, new Set(main)),
    colours,
    mainWords: words(main),
    helpWords: words(others.length ? others : (Object.keys(colours) as BodyPart[]).filter(p => colours[p] === 'help')),
  };
}

const WORD: Record<BodyPart, string> = {
  chestUp: 'chest', chestLow: 'chest', lats: 'back', traps: 'traps', frontDelt: 'shoulders', sideDelt: 'shoulders', rearDelt: 'shoulders',
  biceps: 'biceps', triceps: 'triceps', forearm: 'forearms', abs: 'abs', obliques: 'obliques',
  quads: 'quads', hams: 'hamstrings', glutes: 'glutes', calves: 'calves',
};

/** "Shoulders and triceps". Three at most: the picture shows the rest. */
function words(parts: readonly BodyPart[]): string {
  const list = [...new Set(parts.map(p => WORD[p]))].slice(0, 3);
  const text = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] ?? '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ─── How much work each muscle got ─────────────────────────────────────────────

/** Sets per muscle. A muscle that only helps gets half a set. */
export function setsByPart(lifts: readonly (NamedLift & { sets: number })[]): Partial<Record<BodyPart, number>> {
  const total: Partial<Record<BodyPart, number>> = {};
  for (const lift of lifts) {
    const { main, help } = liftMuscles(lift);
    for (const p of main) total[p] = (total[p] ?? 0) + lift.sets;
    for (const p of help) total[p] = (total[p] ?? 0) + lift.sets / 2;
  }
  return total;
}

/** The colours a finished workout is drawn in, and how many sets each one stands for. */
export const HEAT_KEY = [
  { colour: 'few', from: 1, label: '1 to 2' },
  { colour: 'some', from: 3, label: '3 to 5' },
  { colour: 'lots', from: 6, label: '6 to 8' },
  { colour: 'main', from: 9, label: '9+' },
] as const satisfies readonly { colour: BodyColour; from: number; label: string }[];

/** Only these sides of the body are drawn in all the "how many sets" colours. */
const HEAT_VIEW: Partial<Record<BodyView, BodyView>> = {
  chest: 'front', backBiceps: 'back', shoulder: 'upper', press: 'upper', lateral: 'upper', triceps: 'back', biceps: 'upper', squat: 'pairFront', calves: 'legsBack',
};

/** A finished workout, coloured by the sets each muscle got. */
export function heatLook(name: string, lifts: readonly (NamedLift & { sets: number })[]): BodyLook {
  const colours: BodyColours = {};
  for (const [part, sets] of Object.entries(setsByPart(lifts)) as [BodyPart, number][]) {
    const step = [...HEAT_KEY].reverse().find(k => Math.round(sets) >= k.from);
    if (step) colours[part] = step.colour;
  }
  const { view } = workoutLook(name, lifts);
  return { view: HEAT_VIEW[view] ?? view, colours };
}

// ─── A month and a year ────────────────────────────────────────────────────────

export type HeatStep = keyof typeof HEAT;

/** Sets a week, on Progress. */
export const WEEK_KEY = [
  { colour: 'few', from: 1, label: '1' },
  { colour: 'some', from: 5, label: '5' },
  { colour: 'lots', from: 10, label: '10' },
  { colour: 'main', from: 15, label: '15+' },
] as const satisfies readonly { colour: HeatStep; from: number; label: string }[];

const weekStep = (sets: number): HeatStep | null => [...WEEK_KEY].reverse().find(k => Math.round(sets) >= k.from)?.colour ?? null;

/** The muscles people know by name. The parts of one muscle count as the one that got the most. */
const BY_NAME: readonly [string, readonly BodyPart[]][] = [
  ['Chest', CHEST], ['Back', ['lats']], ['Quads', ['quads']], ['Hamstrings', ['hams']], ['Glutes', ['glutes']],
  ['Shoulders', ['frontDelt', 'sideDelt', 'rearDelt']], ['Biceps', ['biceps']], ['Triceps', ['triceps']],
  ['Abs', ['abs', 'obliques']], ['Calves', ['calves']], ['Traps', ['traps']], ['Forearms', ['forearm']],
];

export interface MuscleCount { name: string; sets: number; step: HeatStep | null }

/** Sets a week for every muscle: the colours, the muscle that got the most and the one that got the least. */
export function weekBalance(lifts: readonly (NamedLift & { sets: number })[], weeks: number): {
  colours: BodyColours; most: MuscleCount | null; least: MuscleCount | null;
} {
  const total = setsByPart(lifts);
  const colours: BodyColours = {};
  for (const [part, sets] of Object.entries(total) as [BodyPart, number][]) {
    const step = weekStep(sets / weeks);
    if (step) colours[part] = step;
  }
  const counts = BY_NAME
    .map(([name, parts]) => {
      const sets = Math.round(Math.max(...parts.map(p => total[p] ?? 0)) / weeks);
      return { name, sets, step: weekStep(sets) };
    })
    .sort((a, b) => b.sets - a.sets);
  const most = counts[0].sets > 0 ? counts[0] : null;
  const last = counts[counts.length - 1];
  return { colours, most, least: most && last.sets < most.sets ? last : null };
}

/** How much a muscle got next to the one that got the most: 1 is that one. */
export function shareStep(share: number): HeatStep | null {
  if (share >= 0.9) return 'main';
  if (share >= 0.65) return 'lots';
  if (share >= 0.35) return 'some';
  return share > 0 ? 'few' : null;
}

/** A year of training: every muscle next to the one that got the most sets. */
export function yearColours(lifts: readonly (NamedLift & { sets: number })[]): BodyColours {
  const total = setsByPart(lifts);
  const top = Math.max(...Object.values(total), 1);
  const colours: BodyColours = {};
  for (const [part, sets] of Object.entries(total) as [BodyPart, number][]) {
    const step = shareStep(sets / top);
    if (step) colours[part] = step;
  }
  return colours;
}
