/**
 * claude.ts — AI food identification.
 *
 * The app never talks to Anthropic directly. It sends the photo to the
 * Supabase Edge Function `identify-food` (supabase/functions/identify-food),
 * which holds the Anthropic API key as a server-side secret and requires the
 * user to be signed in.
 */

import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';

export interface ClaudeFoodResult {
  name:              string;
  brand:             string;
  serving:           string;
  servingGrams:      number;
  kcalPerServing:    number;
  proteinPerServing: number;
  carbsPerServing:   number;
  fatPerServing:     number;
  confidence:        'high' | 'medium' | 'low';
}

const round1 = (n: unknown) => Math.round(Number(n ?? 0) * 10) / 10;

/**
 * Sends a base64-encoded JPEG for identification and returns structured
 * nutrition data. Throws an Error with a user-friendly message on failure.
 */
export async function identifyFoodFromImage(base64: string): Promise<ClaudeFoodResult> {
  const { data, error } = await supabase.functions.invoke('identify-food', {
    body: { image: base64 },
  });

  if (error) {
    // The function returns { error: "friendly message" } for expected failures
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      throw new Error(body?.error ?? 'Food scanning failed.');
    }
    throw new Error('Could not reach food scanning. Check your connection.');
  }

  const parsed = data as Record<string, unknown>;
  return {
    name:              String(parsed.name    ?? 'Unknown food'),
    brand:             String(parsed.brand   ?? ''),
    serving:           String(parsed.serving ?? '100 g'),
    servingGrams:      Number(parsed.servingGrams ?? 100),
    kcalPerServing:    Math.round(Number(parsed.kcalPerServing ?? 0)),
    proteinPerServing: round1(parsed.proteinPerServing),
    carbsPerServing:   round1(parsed.carbsPerServing),
    fatPerServing:     round1(parsed.fatPerServing),
    confidence:        parsed.confidence === 'high' || parsed.confidence === 'medium'
      ? parsed.confidence
      : 'low',
  };
}
