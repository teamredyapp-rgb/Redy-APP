/**
 * The person drawn on Level up and Wrapped, by the gender in the profile.
 * There is no female body yet: until there is, those screens show a placeholder.
 * To add her: save a picture framed like assets/body/figure.webp and name it in FIGURES,
 * and render her front and back like `manFront` and `manBack` and name those in SIDES.
 */

import { FIGURE, type BodyView } from './bodyPictures';

export const FIGURES: Record<'male' | 'female', number | null> = {
  male: FIGURE,
  female: null,
};

/** The same person from the front and the back, with the muscles in colour. */
export const SIDES: Record<keyof typeof FIGURES, readonly [front: BodyView, back: BodyView] | null> = {
  male: ['manFront', 'manBack'],
  female: null,
};

/** Everyone who isn't in FIGURES gets the striped number instead of a body. */
export const hasFigure = (gender: string | null | undefined): gender is keyof typeof FIGURES => !!gender && gender in FIGURES;
