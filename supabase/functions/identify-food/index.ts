// identify-food — Supabase Edge Function
//
// Receives a food photo (base64 JPEG) from the app, asks Claude to identify it,
// and returns nutrition data. The Anthropic API key lives only here, as the
// Supabase secret ANTHROPIC_API_KEY — it is never shipped inside the app.
//
// Only signed-in users of the app can call this (checked below).

import Anthropic from 'npm:@anthropic-ai/sdk@1.16.0';
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';

const MAX_IMAGE_BASE64_CHARS = 7_000_000; // ~5 MB image

const SYSTEM_PROMPT = `You are a precise nutrition expert. When shown a food image, respond ONLY with a single valid JSON object — no markdown, no explanation, nothing else.

Required shape:
{
  "name": "specific food name",
  "brand": "brand name if clearly visible, otherwise empty string",
  "serving": "serving size description (e.g. '1 cup', '100 g', '1 medium')",
  "servingGrams": 120,
  "kcalPerServing": 250,
  "proteinPerServing": 18.5,
  "carbsPerServing": 30.2,
  "fatPerServing": 7.8,
  "confidence": "high"
}

Rules:
- Use typical USDA / standard nutritional values for the identified food.
- Round macros to one decimal place.
- confidence: "high" if clearly identifiable, "medium" if probable, "low" if a guess.
- If food cannot be identified at all: {"error": "Cannot identify food in this image"}`;

const anthropic = new Anthropic(); // reads the ANTHROPIC_API_KEY secret

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // ── Only signed-in users (the public anon key alone is not enough) ──────
  const authHeader = req.headers.get('Authorization') ?? '';
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: 'Please sign in to use food scanning.' }, 401);

  // ── Validate input ──────────────────────────────────────────────────────
  let image: unknown;
  try {
    ({ image } = await req.json());
  } catch {
    return json({ error: 'Invalid request body' }, 400);
  }
  if (typeof image !== 'string' || image.length === 0) {
    return json({ error: 'Missing image' }, 400);
  }
  if (image.length > MAX_IMAGE_BASE64_CHARS) {
    return json({ error: 'Image is too large' }, 413);
  }

  // ── Ask Claude ──────────────────────────────────────────────────────────
  try {
    const response = await anthropic.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      output_config: { effort: 'low' }, // simple, single-image task — keep it fast
      // If a safety classifier declines, retry automatically on a fallback model
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM_PROMPT,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
          { type: 'text', text: 'Identify this food and return the JSON nutrition data.' },
        ],
      }],
    });

    if (response.stop_reason === 'refusal') {
      return json({ error: "Couldn't analyze this photo. Try another one." }, 422);
    }

    const text = response.content
      .filter((b) => b.type === 'text')
      .map((b) => (b as { text: string }).text)
      .join('')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '');

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text);
    } catch {
      return json({ error: 'Could not read the nutrition result. Try again.' }, 502);
    }
    if (parsed.error) return json({ error: String(parsed.error) }, 422);

    return json(parsed);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) {
      return json({ error: 'Too many scans right now. Try again in a minute.' }, 429);
    }
    if (err instanceof Anthropic.APIError) {
      console.error('Anthropic API error', err.status, err.message);
      return json({ error: 'Food scanning is temporarily unavailable.' }, 502);
    }
    console.error('identify-food failed', err);
    return json({ error: 'Food scanning failed.' }, 500);
  }
});
