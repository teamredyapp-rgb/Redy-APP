/**
 * claude.ts — Claude vision API helper for AI food identification.
 *
 * SETUP: Add your Anthropic API key to a .env.local file at the project root:
 *   EXPO_PUBLIC_ANTHROPIC_KEY=sk-ant-...
 *
 * The EXPO_PUBLIC_ prefix is required so Expo exposes the variable to the
 * client bundle. Never commit the actual key — add .env.local to .gitignore.
 *
 * NOTE: For production, proxy this call through a backend (e.g. a Supabase
 * Edge Function) so the key is never shipped in the app bundle.
 */

const API_KEY = process.env.EXPO_PUBLIC_ANTHROPIC_KEY ?? '';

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

/**
 * Sends a base64-encoded JPEG to Claude and returns structured food nutrition
 * data. Throws if the image cannot be identified or the API call fails.
 */
export async function identifyFoodFromImage(base64: string): Promise<ClaudeFoodResult> {
  if (!API_KEY) {
    throw new Error(
      'Anthropic API key not set. Add EXPO_PUBLIC_ANTHROPIC_KEY to your .env.local file.',
    );
  }

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key':         API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type':      'application/json',
    },
    body: JSON.stringify({
      model:      'claude-opus-4-6',
      max_tokens: 512,
      system:     SYSTEM_PROMPT,
      messages: [{
        role:    'user',
        content: [
          {
            type:   'image',
            source: { type: 'base64', media_type: 'image/jpeg', data: base64 },
          },
          {
            type: 'text',
            text: 'Identify this food and return the JSON nutrition data.',
          },
        ],
      }],
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Claude API error ${response.status}: ${body.slice(0, 120)}`);
  }

  const data = await response.json();
  const raw  = (data.content?.[0]?.text ?? '').trim();

  // Strip optional markdown code fences
  const jsonStr = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();

  let parsed: any;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('Claude returned non-JSON response');
  }

  if (parsed.error) throw new Error(parsed.error);

  return {
    name:              String(parsed.name              ?? 'Unknown food'),
    brand:             String(parsed.brand             ?? ''),
    serving:           String(parsed.serving           ?? '100 g'),
    servingGrams:      Number(parsed.servingGrams      ?? 100),
    kcalPerServing:    Math.round(Number(parsed.kcalPerServing    ?? 0)),
    proteinPerServing: Math.round(Number(parsed.proteinPerServing ?? 0) * 10) / 10,
    carbsPerServing:   Math.round(Number(parsed.carbsPerServing   ?? 0) * 10) / 10,
    fatPerServing:     Math.round(Number(parsed.fatPerServing     ?? 0) * 10) / 10,
    confidence:        parsed.confidence in { high: 1, medium: 1, low: 1 }
      ? parsed.confidence
      : 'low',
  };
}
