/** Made by scripts/body-pictures/render.mjs. Do not edit by hand. */
/* eslint-disable @typescript-eslint/no-require-imports */

/** `few` to `lots` are how many sets a muscle got. The most is `main`. */
export type BodyColour = 'main' | 'help' | 'few' | 'some' | 'lots';
export type BodyPart = 'chestUp' | 'chestLow' | 'frontDelt' | 'sideDelt' | 'rearDelt' | 'biceps' | 'triceps' | 'forearm' | 'traps' | 'lats' | 'abs' | 'obliques' | 'glutes' | 'quads' | 'hams' | 'calves';
/** Where the muscle sits in the picture, as shares of its width and height: left, top, width, height. */
type Layer = { box: readonly [number, number, number, number] } & Partial<Record<BodyColour, number>>;
type View = { base: number; parts: Partial<Record<BodyPart, Layer>> };

export const FIGURE: number = require('@/assets/body/figure.webp');

export const BODY_VIEWS = {
  front: {
    base: require('@/assets/body/front.webp'),
    parts: {
      chestUp: { box: [0.1648, 0.3157, 0.6704, 0.1852], main: require('@/assets/body/front-chestUp-main.webp'), help: require('@/assets/body/front-chestUp-help.webp'), few: require('@/assets/body/front-chestUp-few.webp'), some: require('@/assets/body/front-chestUp-some.webp'), lots: require('@/assets/body/front-chestUp-lots.webp') },
      chestLow: { box: [0.1667, 0.3944, 0.6667, 0.2648], main: require('@/assets/body/front-chestLow-main.webp'), help: require('@/assets/body/front-chestLow-help.webp'), few: require('@/assets/body/front-chestLow-few.webp'), some: require('@/assets/body/front-chestLow-some.webp'), lots: require('@/assets/body/front-chestLow-lots.webp') },
      frontDelt: { box: [0.0398, 0.2796, 0.9204, 0.2611], main: require('@/assets/body/front-frontDelt-main.webp'), help: require('@/assets/body/front-frontDelt-help.webp'), few: require('@/assets/body/front-frontDelt-few.webp'), some: require('@/assets/body/front-frontDelt-some.webp'), lots: require('@/assets/body/front-frontDelt-lots.webp') },
      sideDelt: { box: [0, 0.2963, 1, 0.2981], main: require('@/assets/body/front-sideDelt-main.webp'), help: require('@/assets/body/front-sideDelt-help.webp'), few: require('@/assets/body/front-sideDelt-few.webp'), some: require('@/assets/body/front-sideDelt-some.webp'), lots: require('@/assets/body/front-sideDelt-lots.webp') },
      biceps: { box: [0, 0.4917, 1, 0.3194], main: require('@/assets/body/front-biceps-main.webp'), help: require('@/assets/body/front-biceps-help.webp'), few: require('@/assets/body/front-biceps-few.webp'), some: require('@/assets/body/front-biceps-some.webp'), lots: require('@/assets/body/front-biceps-lots.webp') },
      forearm: { box: [0, 0.8, 1, 0.1269], main: require('@/assets/body/front-forearm-main.webp'), help: require('@/assets/body/front-forearm-help.webp'), few: require('@/assets/body/front-forearm-few.webp'), some: require('@/assets/body/front-forearm-some.webp'), lots: require('@/assets/body/front-forearm-lots.webp') },
      traps: { box: [0.2259, 0.1796, 0.5389, 0.1148], main: require('@/assets/body/front-traps-main.webp'), help: require('@/assets/body/front-traps-help.webp'), few: require('@/assets/body/front-traps-few.webp'), some: require('@/assets/body/front-traps-some.webp'), lots: require('@/assets/body/front-traps-lots.webp') },
      lats: { box: [0.0981, 0.5398, 0.8046, 0.2917], main: require('@/assets/body/front-lats-main.webp'), help: require('@/assets/body/front-lats-help.webp'), few: require('@/assets/body/front-lats-few.webp'), some: require('@/assets/body/front-lats-some.webp'), lots: require('@/assets/body/front-lats-lots.webp') },
      abs: { box: [0.3306, 0.5889, 0.3389, 0.4111], main: require('@/assets/body/front-abs-main.webp'), help: require('@/assets/body/front-abs-help.webp'), few: require('@/assets/body/front-abs-few.webp'), some: require('@/assets/body/front-abs-some.webp'), lots: require('@/assets/body/front-abs-lots.webp') },
      obliques: { box: [0.2148, 0.638, 0.5704, 0.362], main: require('@/assets/body/front-obliques-main.webp'), help: require('@/assets/body/front-obliques-help.webp'), few: require('@/assets/body/front-obliques-few.webp'), some: require('@/assets/body/front-obliques-some.webp'), lots: require('@/assets/body/front-obliques-lots.webp') },
    },
  },
  chest: {
    base: require('@/assets/body/chest.webp'),
    parts: {
      chestUp: { box: [0.1648, 0.3148, 0.6648, 0.1861], main: require('@/assets/body/chest-chestUp-main.webp'), help: require('@/assets/body/chest-chestUp-help.webp') },
      chestLow: { box: [0.1667, 0.3944, 0.6602, 0.2667], main: require('@/assets/body/chest-chestLow-main.webp'), help: require('@/assets/body/chest-chestLow-help.webp') },
      frontDelt: { box: [0.0528, 0.2769, 0.912, 0.2648], main: require('@/assets/body/chest-frontDelt-main.webp'), help: require('@/assets/body/chest-frontDelt-help.webp') },
      sideDelt: { box: [0.0176, 0.2926, 0.9824, 0.3037], main: require('@/assets/body/chest-sideDelt-main.webp'), help: require('@/assets/body/chest-sideDelt-help.webp') },
      biceps: { box: [0, 0.4917, 1, 0.3278], main: require('@/assets/body/chest-biceps-main.webp'), help: require('@/assets/body/chest-biceps-help.webp') },
      forearm: { box: [0, 0.7935, 1, 0.1639], main: require('@/assets/body/chest-forearm-main.webp'), help: require('@/assets/body/chest-forearm-help.webp') },
      traps: { box: [0.2472, 0.1759, 0.5306, 0.1185], main: require('@/assets/body/chest-traps-main.webp'), help: require('@/assets/body/chest-traps-help.webp') },
      lats: { box: [0.0833, 0.5407, 0.8204, 0.3009], main: require('@/assets/body/chest-lats-main.webp'), help: require('@/assets/body/chest-lats-help.webp') },
      abs: { box: [0.313, 0.5889, 0.3333, 0.4111], main: require('@/assets/body/chest-abs-main.webp'), help: require('@/assets/body/chest-abs-help.webp') },
      obliques: { box: [0.2222, 0.6361, 0.5657, 0.3639], main: require('@/assets/body/chest-obliques-main.webp'), help: require('@/assets/body/chest-obliques-help.webp') },
    },
  },
  back: {
    base: require('@/assets/body/back.webp'),
    parts: {
      sideDelt: { box: [0, 0.2806, 1, 0.2954], main: require('@/assets/body/back-sideDelt-main.webp'), help: require('@/assets/body/back-sideDelt-help.webp'), few: require('@/assets/body/back-sideDelt-few.webp'), some: require('@/assets/body/back-sideDelt-some.webp'), lots: require('@/assets/body/back-sideDelt-lots.webp') },
      rearDelt: { box: [0.0426, 0.3056, 0.9148, 0.2324], main: require('@/assets/body/back-rearDelt-main.webp'), help: require('@/assets/body/back-rearDelt-help.webp'), few: require('@/assets/body/back-rearDelt-few.webp'), some: require('@/assets/body/back-rearDelt-some.webp'), lots: require('@/assets/body/back-rearDelt-lots.webp') },
      triceps: { box: [0, 0.4815, 1, 0.3278], main: require('@/assets/body/back-triceps-main.webp'), help: require('@/assets/body/back-triceps-help.webp'), few: require('@/assets/body/back-triceps-few.webp'), some: require('@/assets/body/back-triceps-some.webp'), lots: require('@/assets/body/back-triceps-lots.webp') },
      forearm: { box: [0, 0.7593, 1, 0.1602], main: require('@/assets/body/back-forearm-main.webp'), help: require('@/assets/body/back-forearm-help.webp'), few: require('@/assets/body/back-forearm-few.webp'), some: require('@/assets/body/back-forearm-some.webp'), lots: require('@/assets/body/back-forearm-lots.webp') },
      traps: { box: [0.1889, 0.1509, 0.6222, 0.6907], main: require('@/assets/body/back-traps-main.webp'), help: require('@/assets/body/back-traps-help.webp'), few: require('@/assets/body/back-traps-few.webp'), some: require('@/assets/body/back-traps-some.webp'), lots: require('@/assets/body/back-traps-lots.webp') },
      lats: { box: [0.0759, 0.4093, 0.8481, 0.4398], main: require('@/assets/body/back-lats-main.webp'), help: require('@/assets/body/back-lats-help.webp'), few: require('@/assets/body/back-lats-few.webp'), some: require('@/assets/body/back-lats-some.webp'), lots: require('@/assets/body/back-lats-lots.webp') },
      obliques: { box: [0.2648, 0.8204, 0.4713, 0.1796], main: require('@/assets/body/back-obliques-main.webp'), help: require('@/assets/body/back-obliques-help.webp'), few: require('@/assets/body/back-obliques-few.webp'), some: require('@/assets/body/back-obliques-some.webp'), lots: require('@/assets/body/back-obliques-lots.webp') },
    },
  },
  backBiceps: {
    base: require('@/assets/body/backBiceps.webp'),
    parts: {
      sideDelt: { box: [0, 0.275, 0.9972, 0.3111], main: require('@/assets/body/backBiceps-sideDelt-main.webp'), help: require('@/assets/body/backBiceps-sideDelt-help.webp') },
      rearDelt: { box: [0.0565, 0.3028, 0.9046, 0.2361], main: require('@/assets/body/backBiceps-rearDelt-main.webp'), help: require('@/assets/body/backBiceps-rearDelt-help.webp') },
      triceps: { box: [0, 0.4815, 1, 0.3352], main: require('@/assets/body/backBiceps-triceps-main.webp'), help: require('@/assets/body/backBiceps-triceps-help.webp') },
      forearm: { box: [0, 0.7556, 1, 0.1741], main: require('@/assets/body/backBiceps-forearm-main.webp'), help: require('@/assets/body/backBiceps-forearm-help.webp') },
      traps: { box: [0.2028, 0.1509, 0.6176, 0.6907], main: require('@/assets/body/backBiceps-traps-main.webp'), help: require('@/assets/body/backBiceps-traps-help.webp') },
      lats: { box: [0.0796, 0.4083, 0.8407, 0.4444], main: require('@/assets/body/backBiceps-lats-main.webp'), help: require('@/assets/body/backBiceps-lats-help.webp') },
      obliques: { box: [0.262, 0.8111, 0.4713, 0.1889], main: require('@/assets/body/backBiceps-obliques-main.webp'), help: require('@/assets/body/backBiceps-obliques-help.webp') },
    },
  },
  legs: {
    base: require('@/assets/body/legs.webp'),
    parts: {
      abs: { box: [0.4565, 0, 0.1352, 0.1083], main: require('@/assets/body/legs-abs-main.webp'), help: require('@/assets/body/legs-abs-help.webp'), few: require('@/assets/body/legs-abs-few.webp'), some: require('@/assets/body/legs-abs-some.webp'), lots: require('@/assets/body/legs-abs-lots.webp') },
      obliques: { box: [0.3583, 0, 0.2861, 0.0861], main: require('@/assets/body/legs-obliques-main.webp'), help: require('@/assets/body/legs-obliques-help.webp'), few: require('@/assets/body/legs-obliques-few.webp'), some: require('@/assets/body/legs-obliques-some.webp'), lots: require('@/assets/body/legs-obliques-lots.webp') },
      glutes: { box: [0.3074, 0.0194, 0.3639, 0.2056], main: require('@/assets/body/legs-glutes-main.webp'), help: require('@/assets/body/legs-glutes-help.webp'), few: require('@/assets/body/legs-glutes-few.webp'), some: require('@/assets/body/legs-glutes-some.webp'), lots: require('@/assets/body/legs-glutes-lots.webp') },
      quads: { box: [0.287, 0.063, 0.4111, 0.4157], main: require('@/assets/body/legs-quads-main.webp'), help: require('@/assets/body/legs-quads-help.webp'), few: require('@/assets/body/legs-quads-few.webp'), some: require('@/assets/body/legs-quads-some.webp'), lots: require('@/assets/body/legs-quads-lots.webp') },
      hams: { box: [0.2898, 0.3731, 0.3806, 0.1778], main: require('@/assets/body/legs-hams-main.webp'), help: require('@/assets/body/legs-hams-help.webp'), few: require('@/assets/body/legs-hams-few.webp'), some: require('@/assets/body/legs-hams-some.webp'), lots: require('@/assets/body/legs-hams-lots.webp') },
      calves: { box: [0.2463, 0.5361, 0.4444, 0.288], main: require('@/assets/body/legs-calves-main.webp'), help: require('@/assets/body/legs-calves-help.webp'), few: require('@/assets/body/legs-calves-few.webp'), some: require('@/assets/body/legs-calves-some.webp'), lots: require('@/assets/body/legs-calves-lots.webp') },
    },
  },
  legsBack: {
    base: require('@/assets/body/legsBack.webp'),
    parts: {
      obliques: { box: [0.3139, 0, 0.3694, 0.1176], main: require('@/assets/body/legsBack-obliques-main.webp'), help: require('@/assets/body/legsBack-obliques-help.webp'), few: require('@/assets/body/legsBack-obliques-few.webp'), some: require('@/assets/body/legsBack-obliques-some.webp'), lots: require('@/assets/body/legsBack-obliques-lots.webp') },
      glutes: { box: [0.2639, 0.0602, 0.4852, 0.3019], main: require('@/assets/body/legsBack-glutes-main.webp'), help: require('@/assets/body/legsBack-glutes-help.webp'), few: require('@/assets/body/legsBack-glutes-few.webp'), some: require('@/assets/body/legsBack-glutes-some.webp'), lots: require('@/assets/body/legsBack-glutes-lots.webp') },
      quads: { box: [0.2333, 0.2852, 0.5315, 0.3574], main: require('@/assets/body/legsBack-quads-main.webp'), help: require('@/assets/body/legsBack-quads-help.webp'), few: require('@/assets/body/legsBack-quads-few.webp'), some: require('@/assets/body/legsBack-quads-some.webp'), lots: require('@/assets/body/legsBack-quads-lots.webp') },
      hams: { box: [0.2583, 0.3417, 0.513, 0.4407], main: require('@/assets/body/legsBack-hams-main.webp'), help: require('@/assets/body/legsBack-hams-help.webp'), few: require('@/assets/body/legsBack-hams-few.webp'), some: require('@/assets/body/legsBack-hams-some.webp'), lots: require('@/assets/body/legsBack-hams-lots.webp') },
      calves: { box: [0.2213, 0.7278, 0.612, 0.2722], main: require('@/assets/body/legsBack-calves-main.webp'), help: require('@/assets/body/legsBack-calves-help.webp'), few: require('@/assets/body/legsBack-calves-few.webp'), some: require('@/assets/body/legsBack-calves-some.webp'), lots: require('@/assets/body/legsBack-calves-lots.webp') },
    },
  },
  pairFront: {
    base: require('@/assets/body/pairFront.webp'),
    parts: {
      abs: { box: [0.4046, 0, 0.1519, 0.2472], main: require('@/assets/body/pairFront-abs-main.webp'), help: require('@/assets/body/pairFront-abs-help.webp'), few: require('@/assets/body/pairFront-abs-few.webp'), some: require('@/assets/body/pairFront-abs-some.webp'), lots: require('@/assets/body/pairFront-abs-lots.webp') },
      obliques: { box: [0.338, 0, 0.3296, 0.2213], main: require('@/assets/body/pairFront-obliques-main.webp'), help: require('@/assets/body/pairFront-obliques-help.webp'), few: require('@/assets/body/pairFront-obliques-few.webp'), some: require('@/assets/body/pairFront-obliques-some.webp'), lots: require('@/assets/body/pairFront-obliques-lots.webp') },
      glutes: { box: [0.3231, 0.162, 0.3657, 0.187], main: require('@/assets/body/pairFront-glutes-main.webp'), help: require('@/assets/body/pairFront-glutes-help.webp'), few: require('@/assets/body/pairFront-glutes-few.webp'), some: require('@/assets/body/pairFront-glutes-some.webp'), lots: require('@/assets/body/pairFront-glutes-lots.webp') },
      quads: { box: [0.2954, 0.2028, 0.4185, 0.4102], main: require('@/assets/body/pairFront-quads-main.webp'), help: require('@/assets/body/pairFront-quads-help.webp'), few: require('@/assets/body/pairFront-quads-few.webp'), some: require('@/assets/body/pairFront-quads-some.webp'), lots: require('@/assets/body/pairFront-quads-lots.webp') },
      hams: { box: [0.3194, 0.512, 0.3861, 0.1667], main: require('@/assets/body/pairFront-hams-main.webp'), help: require('@/assets/body/pairFront-hams-help.webp'), few: require('@/assets/body/pairFront-hams-few.webp'), some: require('@/assets/body/pairFront-hams-some.webp'), lots: require('@/assets/body/pairFront-hams-lots.webp') },
      calves: { box: [0.2954, 0.6759, 0.4519, 0.2426], main: require('@/assets/body/pairFront-calves-main.webp'), help: require('@/assets/body/pairFront-calves-help.webp'), few: require('@/assets/body/pairFront-calves-few.webp'), some: require('@/assets/body/pairFront-calves-some.webp'), lots: require('@/assets/body/pairFront-calves-lots.webp') },
    },
  },
  pairBack: {
    base: require('@/assets/body/pairBack.webp'),
    parts: {
      traps: { box: [0.5065, 0, 0.0472, 0.025], main: require('@/assets/body/pairBack-traps-main.webp'), help: require('@/assets/body/pairBack-traps-help.webp'), few: require('@/assets/body/pairBack-traps-few.webp'), some: require('@/assets/body/pairBack-traps-some.webp'), lots: require('@/assets/body/pairBack-traps-lots.webp') },
      lats: { box: [0.3398, 0, 0.4259, 0.0519], main: require('@/assets/body/pairBack-lats-main.webp'), help: require('@/assets/body/pairBack-lats-help.webp'), few: require('@/assets/body/pairBack-lats-few.webp'), some: require('@/assets/body/pairBack-lats-some.webp'), lots: require('@/assets/body/pairBack-lats-lots.webp') },
      obliques: { box: [0.3398, 0.0009, 0.312, 0.1722], main: require('@/assets/body/pairBack-obliques-main.webp'), help: require('@/assets/body/pairBack-obliques-help.webp'), few: require('@/assets/body/pairBack-obliques-few.webp'), some: require('@/assets/body/pairBack-obliques-some.webp'), lots: require('@/assets/body/pairBack-obliques-lots.webp') },
      glutes: { box: [0.3139, 0.1306, 0.3824, 0.2343], main: require('@/assets/body/pairBack-glutes-main.webp'), help: require('@/assets/body/pairBack-glutes-help.webp'), few: require('@/assets/body/pairBack-glutes-few.webp'), some: require('@/assets/body/pairBack-glutes-some.webp'), lots: require('@/assets/body/pairBack-glutes-lots.webp') },
      quads: { box: [0.2898, 0.3056, 0.4204, 0.2759], main: require('@/assets/body/pairBack-quads-main.webp'), help: require('@/assets/body/pairBack-quads-help.webp'), few: require('@/assets/body/pairBack-quads-few.webp'), some: require('@/assets/body/pairBack-quads-some.webp'), lots: require('@/assets/body/pairBack-quads-lots.webp') },
      hams: { box: [0.3093, 0.3481, 0.4028, 0.3444], main: require('@/assets/body/pairBack-hams-main.webp'), help: require('@/assets/body/pairBack-hams-help.webp'), few: require('@/assets/body/pairBack-hams-few.webp'), some: require('@/assets/body/pairBack-hams-some.webp'), lots: require('@/assets/body/pairBack-hams-lots.webp') },
      calves: { box: [0.2796, 0.6509, 0.4796, 0.3491], main: require('@/assets/body/pairBack-calves-main.webp'), help: require('@/assets/body/pairBack-calves-help.webp'), few: require('@/assets/body/pairBack-calves-few.webp'), some: require('@/assets/body/pairBack-calves-some.webp'), lots: require('@/assets/body/pairBack-calves-lots.webp') },
    },
  },
  upper: {
    base: require('@/assets/body/upper.webp'),
    parts: {
      chestUp: { box: [0.212, 0.3324, 0.5593, 0.1685], main: require('@/assets/body/upper-chestUp-main.webp'), help: require('@/assets/body/upper-chestUp-help.webp'), few: require('@/assets/body/upper-chestUp-few.webp'), some: require('@/assets/body/upper-chestUp-some.webp'), lots: require('@/assets/body/upper-chestUp-lots.webp') },
      chestLow: { box: [0.2083, 0.4056, 0.5602, 0.238], main: require('@/assets/body/upper-chestLow-main.webp'), help: require('@/assets/body/upper-chestLow-help.webp'), few: require('@/assets/body/upper-chestLow-few.webp'), some: require('@/assets/body/upper-chestLow-some.webp'), lots: require('@/assets/body/upper-chestLow-lots.webp') },
      frontDelt: { box: [0.1296, 0.2981, 0.7731, 0.2398], main: require('@/assets/body/upper-frontDelt-main.webp'), help: require('@/assets/body/upper-frontDelt-help.webp'), few: require('@/assets/body/upper-frontDelt-few.webp'), some: require('@/assets/body/upper-frontDelt-some.webp'), lots: require('@/assets/body/upper-frontDelt-lots.webp') },
      sideDelt: { box: [0.1185, 0.3102, 0.8722, 0.3028], main: require('@/assets/body/upper-sideDelt-main.webp'), help: require('@/assets/body/upper-sideDelt-help.webp'), few: require('@/assets/body/upper-sideDelt-few.webp'), some: require('@/assets/body/upper-sideDelt-some.webp'), lots: require('@/assets/body/upper-sideDelt-lots.webp') },
      biceps: { box: [0.0259, 0.4926, 0.9741, 0.3019], main: require('@/assets/body/upper-biceps-main.webp'), help: require('@/assets/body/upper-biceps-help.webp'), few: require('@/assets/body/upper-biceps-few.webp'), some: require('@/assets/body/upper-biceps-some.webp'), lots: require('@/assets/body/upper-biceps-lots.webp') },
      forearm: { box: [0, 0.7222, 1, 0.2556], main: require('@/assets/body/upper-forearm-main.webp'), help: require('@/assets/body/upper-forearm-help.webp'), few: require('@/assets/body/upper-forearm-few.webp'), some: require('@/assets/body/upper-forearm-some.webp'), lots: require('@/assets/body/upper-forearm-lots.webp') },
      traps: { box: [0.3046, 0.2037, 0.4509, 0.112], main: require('@/assets/body/upper-traps-main.webp'), help: require('@/assets/body/upper-traps-help.webp'), few: require('@/assets/body/upper-traps-few.webp'), some: require('@/assets/body/upper-traps-some.webp'), lots: require('@/assets/body/upper-traps-lots.webp') },
      lats: { box: [0.1667, 0.537, 0.6602, 0.2954], main: require('@/assets/body/upper-lats-main.webp'), help: require('@/assets/body/upper-lats-help.webp'), few: require('@/assets/body/upper-lats-few.webp'), some: require('@/assets/body/upper-lats-some.webp'), lots: require('@/assets/body/upper-lats-lots.webp') },
      abs: { box: [0.3157, 0.5787, 0.2787, 0.4213], main: require('@/assets/body/upper-abs-main.webp'), help: require('@/assets/body/upper-abs-help.webp'), few: require('@/assets/body/upper-abs-few.webp'), some: require('@/assets/body/upper-abs-some.webp'), lots: require('@/assets/body/upper-abs-lots.webp') },
      obliques: { box: [0.2611, 0.6194, 0.4898, 0.3806], main: require('@/assets/body/upper-obliques-main.webp'), help: require('@/assets/body/upper-obliques-help.webp'), few: require('@/assets/body/upper-obliques-few.webp'), some: require('@/assets/body/upper-obliques-some.webp'), lots: require('@/assets/body/upper-obliques-lots.webp') },
    },
  },
  shoulder: {
    base: require('@/assets/body/shoulder.webp'),
    parts: {
      chestUp: { box: [0.4713, 0.3528, 0.5009, 0.2269], main: require('@/assets/body/shoulder-chestUp-main.webp'), help: require('@/assets/body/shoulder-chestUp-help.webp') },
      chestLow: { box: [0.4759, 0.4519, 0.5241, 0.3148], main: require('@/assets/body/shoulder-chestLow-main.webp'), help: require('@/assets/body/shoulder-chestLow-help.webp') },
      frontDelt: { box: [0.3074, 0.3046, 0.6741, 0.3306], main: require('@/assets/body/shoulder-frontDelt-main.webp'), help: require('@/assets/body/shoulder-frontDelt-help.webp') },
      sideDelt: { box: [0.125, 0.3176, 0.2898, 0.4296], main: require('@/assets/body/shoulder-sideDelt-main.webp'), help: require('@/assets/body/shoulder-sideDelt-help.webp') },
      rearDelt: { box: [0.1426, 0.4185, 0.0787, 0.2278], main: require('@/assets/body/shoulder-rearDelt-main.webp'), help: require('@/assets/body/shoulder-rearDelt-help.webp') },
      biceps: { box: [0.1019, 0.5685, 0.8981, 0.4315], main: require('@/assets/body/shoulder-biceps-main.webp'), help: require('@/assets/body/shoulder-biceps-help.webp') },
      triceps: { box: [0.05, 0.6546, 0.0991, 0.3037], main: require('@/assets/body/shoulder-triceps-main.webp'), help: require('@/assets/body/shoulder-triceps-help.webp') },
      forearm: { box: [0.037, 0.8435, 0.963, 0.1565], main: require('@/assets/body/shoulder-forearm-main.webp'), help: require('@/assets/body/shoulder-forearm-help.webp') },
      traps: { box: [0.3435, 0.1833, 0.4519, 0.1546], main: require('@/assets/body/shoulder-traps-main.webp'), help: require('@/assets/body/shoulder-traps-help.webp') },
      lats: { box: [0.3324, 0.6287, 0.2574, 0.3713], main: require('@/assets/body/shoulder-lats-main.webp'), help: require('@/assets/body/shoulder-lats-help.webp') },
      abs: { box: [0.6954, 0.6741, 0.2278, 0.3259], main: require('@/assets/body/shoulder-abs-main.webp'), help: require('@/assets/body/shoulder-abs-help.webp') },
      obliques: { box: [0.4296, 0.7296, 0.4991, 0.2704], main: require('@/assets/body/shoulder-obliques-main.webp'), help: require('@/assets/body/shoulder-obliques-help.webp') },
    },
  },
  press: {
    base: require('@/assets/body/press.webp'),
    parts: {
      chestUp: { box: [0.3676, 0.3491, 0.6324, 0.2315], main: require('@/assets/body/press-chestUp-main.webp'), help: require('@/assets/body/press-chestUp-help.webp') },
      chestLow: { box: [0.3713, 0.4491, 0.6287, 0.3259], main: require('@/assets/body/press-chestLow-main.webp'), help: require('@/assets/body/press-chestLow-help.webp') },
      frontDelt: { box: [0.1861, 0.3028, 0.8139, 0.3306], main: require('@/assets/body/press-frontDelt-main.webp'), help: require('@/assets/body/press-frontDelt-help.webp') },
      sideDelt: { box: [0.0398, 0.3176, 0.9139, 0.4204], main: require('@/assets/body/press-sideDelt-main.webp'), help: require('@/assets/body/press-sideDelt-help.webp') },
      biceps: { box: [0, 0.5694, 0.3907, 0.4231], main: require('@/assets/body/press-biceps-main.webp'), help: require('@/assets/body/press-biceps-help.webp') },
      triceps: { box: [0, 0.7204, 1, 0.1463], main: require('@/assets/body/press-triceps-main.webp'), help: require('@/assets/body/press-triceps-help.webp') },
      forearm: { box: [0, 0.9565, 0.138, 0.0435], main: require('@/assets/body/press-forearm-main.webp'), help: require('@/assets/body/press-forearm-help.webp') },
      traps: { box: [0.3361, 0.1769, 0.5435, 0.1472], main: require('@/assets/body/press-traps-main.webp'), help: require('@/assets/body/press-traps-help.webp') },
      lats: { box: [0.2704, 0.6296, 0.7296, 0.3704], main: require('@/assets/body/press-lats-main.webp'), help: require('@/assets/body/press-lats-help.webp') },
      abs: { box: [0.6148, 0.6806, 0.3241, 0.3194], main: require('@/assets/body/press-abs-main.webp'), help: require('@/assets/body/press-abs-help.webp') },
      obliques: { box: [0.3713, 0.7389, 0.612, 0.2611], main: require('@/assets/body/press-obliques-main.webp'), help: require('@/assets/body/press-obliques-help.webp') },
    },
  },
  lateral: {
    base: require('@/assets/body/lateral.webp'),
    parts: {
      chestUp: { box: [0.487, 0.3389, 0.4019, 0.2491], main: require('@/assets/body/lateral-chestUp-main.webp'), help: require('@/assets/body/lateral-chestUp-help.webp') },
      chestLow: { box: [0.4926, 0.4481, 0.4463, 0.3398], main: require('@/assets/body/lateral-chestLow-main.webp'), help: require('@/assets/body/lateral-chestLow-help.webp') },
      frontDelt: { box: [0.3333, 0.2861, 0.5333, 0.3667], main: require('@/assets/body/lateral-frontDelt-main.webp'), help: require('@/assets/body/lateral-frontDelt-help.webp') },
      sideDelt: { box: [0.1093, 0.2981, 0.2981, 0.4852], main: require('@/assets/body/lateral-sideDelt-main.webp'), help: require('@/assets/body/lateral-sideDelt-help.webp') },
      rearDelt: { box: [0.0907, 0.3472, 0.163, 0.3426], main: require('@/assets/body/lateral-rearDelt-main.webp'), help: require('@/assets/body/lateral-rearDelt-help.webp') },
      biceps: { box: [0.1028, 0.5759, 0.7806, 0.4241], main: require('@/assets/body/lateral-biceps-main.webp'), help: require('@/assets/body/lateral-biceps-help.webp') },
      triceps: { box: [0.0324, 0.6537, 0.0954, 0.3463], main: require('@/assets/body/lateral-triceps-main.webp'), help: require('@/assets/body/lateral-triceps-help.webp') },
      forearm: { box: [0.063, 0.8296, 0.8991, 0.1704], main: require('@/assets/body/lateral-forearm-main.webp'), help: require('@/assets/body/lateral-forearm-help.webp') },
      traps: { box: [0.2315, 0.1546, 0.2593, 0.2028], main: require('@/assets/body/lateral-traps-main.webp'), help: require('@/assets/body/lateral-traps-help.webp') },
      lats: { box: [0.3759, 0.6417, 0.2287, 0.3583], main: require('@/assets/body/lateral-lats-main.webp'), help: require('@/assets/body/lateral-lats-help.webp') },
      abs: { box: [0.6991, 0.7083, 0.1806, 0.2917], main: require('@/assets/body/lateral-abs-main.webp'), help: require('@/assets/body/lateral-abs-help.webp') },
      obliques: { box: [0.4296, 0.7694, 0.2935, 0.2306], main: require('@/assets/body/lateral-obliques-main.webp'), help: require('@/assets/body/lateral-obliques-help.webp') },
    },
  },
  triceps: {
    base: require('@/assets/body/triceps.webp'),
    parts: {
      frontDelt: { box: [0.5843, 0.1963, 0.0898, 0.2194], main: require('@/assets/body/triceps-frontDelt-main.webp'), help: require('@/assets/body/triceps-frontDelt-help.webp') },
      sideDelt: { box: [0.4491, 0.1565, 0.2222, 0.3852], main: require('@/assets/body/triceps-sideDelt-main.webp'), help: require('@/assets/body/triceps-sideDelt-help.webp') },
      rearDelt: { box: [0, 0.1861, 0.5343, 0.287], main: require('@/assets/body/triceps-rearDelt-main.webp'), help: require('@/assets/body/triceps-rearDelt-help.webp') },
      biceps: { box: [0.6389, 0.4611, 0.1472, 0.2639], main: require('@/assets/body/triceps-biceps-main.webp'), help: require('@/assets/body/triceps-biceps-help.webp') },
      triceps: { box: [0, 0.4028, 0.65, 0.4287], main: require('@/assets/body/triceps-triceps-main.webp'), help: require('@/assets/body/triceps-triceps-help.webp') },
      forearm: { box: [0, 0.6685, 0.9407, 0.3315], main: require('@/assets/body/triceps-forearm-main.webp'), help: require('@/assets/body/triceps-forearm-help.webp') },
      traps: { box: [0.0019, 0.037, 0.4769, 0.7731], main: require('@/assets/body/triceps-traps-main.webp'), help: require('@/assets/body/triceps-traps-help.webp') },
      lats: { box: [0, 0.3204, 0.5194, 0.5269], main: require('@/assets/body/triceps-lats-main.webp'), help: require('@/assets/body/triceps-lats-help.webp') },
      obliques: { box: [0.375, 0.7361, 0.1861, 0.2639], main: require('@/assets/body/triceps-obliques-main.webp'), help: require('@/assets/body/triceps-obliques-help.webp') },
    },
  },
  biceps: {
    base: require('@/assets/body/biceps.webp'),
    parts: {
      chestUp: { box: [0, 0.1157, 0.4759, 0.2009], main: require('@/assets/body/biceps-chestUp-main.webp'), help: require('@/assets/body/biceps-chestUp-help.webp') },
      chestLow: { box: [0, 0.2093, 0.4722, 0.2889], main: require('@/assets/body/biceps-chestLow-main.webp'), help: require('@/assets/body/biceps-chestLow-help.webp') },
      frontDelt: { box: [0, 0.0731, 0.6417, 0.2907], main: require('@/assets/body/biceps-frontDelt-main.webp'), help: require('@/assets/body/biceps-frontDelt-help.webp') },
      sideDelt: { box: [0.4898, 0.0852, 0.2935, 0.3815], main: require('@/assets/body/biceps-sideDelt-main.webp'), help: require('@/assets/body/biceps-sideDelt-help.webp') },
      biceps: { box: [0.4546, 0.3074, 0.3852, 0.3898], main: require('@/assets/body/biceps-biceps-main.webp'), help: require('@/assets/body/biceps-biceps-help.webp') },
      triceps: { box: [0.7833, 0.4546, 0.0519, 0.1657], main: require('@/assets/body/biceps-triceps-main.webp'), help: require('@/assets/body/biceps-triceps-help.webp') },
      forearm: { box: [0.6852, 0.613, 0.3148, 0.387], main: require('@/assets/body/biceps-forearm-main.webp'), help: require('@/assets/body/biceps-forearm-help.webp') },
      traps: { box: [0.0315, 0, 0.4639, 0.1083], main: require('@/assets/body/biceps-traps-main.webp'), help: require('@/assets/body/biceps-traps-help.webp') },
      lats: { box: [0.3602, 0.363, 0.2222, 0.3981], main: require('@/assets/body/biceps-lats-main.webp'), help: require('@/assets/body/biceps-lats-help.webp') },
      abs: { box: [0, 0.4204, 0.2472, 0.5796], main: require('@/assets/body/biceps-abs-main.webp'), help: require('@/assets/body/biceps-abs-help.webp') },
      obliques: { box: [0, 0.4759, 0.4796, 0.5241], main: require('@/assets/body/biceps-obliques-main.webp'), help: require('@/assets/body/biceps-obliques-help.webp') },
      glutes: { box: [0.4361, 0.9389, 0.0389, 0.0611], main: require('@/assets/body/biceps-glutes-main.webp'), help: require('@/assets/body/biceps-glutes-help.webp') },
    },
  },
  squat: {
    base: require('@/assets/body/squat.webp'),
    parts: {
      abs: { box: [0.3852, 0, 0.1778, 0.1213], main: require('@/assets/body/squat-abs-main.webp'), help: require('@/assets/body/squat-abs-help.webp') },
      obliques: { box: [0.3056, 0, 0.387, 0.0889], main: require('@/assets/body/squat-obliques-main.webp'), help: require('@/assets/body/squat-obliques-help.webp') },
      glutes: { box: [0.2685, 0.0111, 0.4843, 0.2583], main: require('@/assets/body/squat-glutes-main.webp'), help: require('@/assets/body/squat-glutes-help.webp') },
      quads: { box: [0.2315, 0.062, 0.5546, 0.5537], main: require('@/assets/body/squat-quads-main.webp'), help: require('@/assets/body/squat-quads-help.webp') },
      hams: { box: [0.2667, 0.4759, 0.5083, 0.2287], main: require('@/assets/body/squat-hams-main.webp'), help: require('@/assets/body/squat-hams-help.webp') },
      calves: { box: [0.238, 0.6944, 0.5926, 0.3056], main: require('@/assets/body/squat-calves-main.webp'), help: require('@/assets/body/squat-calves-help.webp') },
    },
  },
  core: {
    base: require('@/assets/body/core.webp'),
    parts: {
      chestUp: { box: [0.1676, 0, 0.6565, 0.1676], main: require('@/assets/body/core-chestUp-main.webp'), help: require('@/assets/body/core-chestUp-help.webp'), few: require('@/assets/body/core-chestUp-few.webp'), some: require('@/assets/body/core-chestUp-some.webp'), lots: require('@/assets/body/core-chestUp-lots.webp') },
      chestLow: { box: [0.1694, 0.0454, 0.6509, 0.2639], main: require('@/assets/body/core-chestLow-main.webp'), help: require('@/assets/body/core-chestLow-help.webp'), few: require('@/assets/body/core-chestLow-few.webp'), some: require('@/assets/body/core-chestLow-some.webp'), lots: require('@/assets/body/core-chestLow-lots.webp') },
      frontDelt: { box: [0.063, 0, 0.9009, 0.2157], main: require('@/assets/body/core-frontDelt-main.webp'), help: require('@/assets/body/core-frontDelt-help.webp'), few: require('@/assets/body/core-frontDelt-few.webp'), some: require('@/assets/body/core-frontDelt-some.webp'), lots: require('@/assets/body/core-frontDelt-lots.webp') },
      sideDelt: { box: [0.0398, 0, 0.9602, 0.2704], main: require('@/assets/body/core-sideDelt-main.webp'), help: require('@/assets/body/core-sideDelt-help.webp'), few: require('@/assets/body/core-sideDelt-few.webp'), some: require('@/assets/body/core-sideDelt-some.webp'), lots: require('@/assets/body/core-sideDelt-lots.webp') },
      biceps: { box: [0, 0.1417, 1, 0.3398], main: require('@/assets/body/core-biceps-main.webp'), help: require('@/assets/body/core-biceps-help.webp'), few: require('@/assets/body/core-biceps-few.webp'), some: require('@/assets/body/core-biceps-some.webp'), lots: require('@/assets/body/core-biceps-lots.webp') },
      forearm: { box: [0, 0.4694, 1, 0.1907], main: require('@/assets/body/core-forearm-main.webp'), help: require('@/assets/body/core-forearm-help.webp'), few: require('@/assets/body/core-forearm-few.webp'), some: require('@/assets/body/core-forearm-some.webp'), lots: require('@/assets/body/core-forearm-lots.webp') },
      lats: { box: [0.0972, 0.1889, 0.8093, 0.338], main: require('@/assets/body/core-lats-main.webp'), help: require('@/assets/body/core-lats-help.webp'), few: require('@/assets/body/core-lats-few.webp'), some: require('@/assets/body/core-lats-some.webp'), lots: require('@/assets/body/core-lats-lots.webp') },
      abs: { box: [0.3046, 0.2343, 0.3296, 0.6963], main: require('@/assets/body/core-abs-main.webp'), help: require('@/assets/body/core-abs-help.webp'), few: require('@/assets/body/core-abs-few.webp'), some: require('@/assets/body/core-abs-some.webp'), lots: require('@/assets/body/core-abs-lots.webp') },
      obliques: { box: [0.2278, 0.2852, 0.5593, 0.5926], main: require('@/assets/body/core-obliques-main.webp'), help: require('@/assets/body/core-obliques-help.webp'), few: require('@/assets/body/core-obliques-few.webp'), some: require('@/assets/body/core-obliques-some.webp'), lots: require('@/assets/body/core-obliques-lots.webp') },
      glutes: { box: [0.2019, 0.7343, 0.6157, 0.2657], main: require('@/assets/body/core-glutes-main.webp'), help: require('@/assets/body/core-glutes-help.webp'), few: require('@/assets/body/core-glutes-few.webp'), some: require('@/assets/body/core-glutes-some.webp'), lots: require('@/assets/body/core-glutes-lots.webp') },
      quads: { box: [0.1889, 0.8324, 0.6213, 0.1676], main: require('@/assets/body/core-quads-main.webp'), help: require('@/assets/body/core-quads-help.webp'), few: require('@/assets/body/core-quads-few.webp'), some: require('@/assets/body/core-quads-some.webp'), lots: require('@/assets/body/core-quads-lots.webp') },
    },
  },
  calves: {
    base: require('@/assets/body/calves.webp'),
    parts: {
      quads: { box: [0.3769, 0, 0.0361, 0.062], main: require('@/assets/body/calves-quads-main.webp'), help: require('@/assets/body/calves-quads-help.webp') },
      hams: { box: [0.1713, 0, 0.6167, 0.187], main: require('@/assets/body/calves-hams-main.webp'), help: require('@/assets/body/calves-hams-help.webp') },
      calves: { box: [0.0889, 0.0991, 0.7509, 0.5972], main: require('@/assets/body/calves-calves-main.webp'), help: require('@/assets/body/calves-calves-help.webp') },
    },
  },
} satisfies Record<string, View>;

export type BodyView = keyof typeof BODY_VIEWS;
