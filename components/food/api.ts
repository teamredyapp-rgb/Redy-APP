/**
 * Open Food Facts: name search (with a small cache, a timeout and retries) and
 * barcode lookup. No account is needed for either.
 */

import type { FoodResult } from './types';

const OFF_SEARCH =
  'https://world.openfoodfacts.org/cgi/search.pl' +
  '?json=1&page_size=20' +
  '&fields=code,product_name,brands,nutriments,serving_size,serving_quantity,image_url';

export const OFF_SITE = 'https://world.openfoodfacts.org';

const TIMEOUT_MS = 8000;
const RETRIES = 2;
const RETRY_WAIT_MS = 700;
const CACHE_MAX = 10;

interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  nutriments?: Record<string, number | string | undefined>;
  serving_size?: string;
  serving_quantity?: number | string;
  image_url?: string;
}

const num = (v: number | string | undefined): number | undefined => {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

function parseProduct(p: OffProduct): FoodResult {
  const n = p.nutriments ?? {};
  const sg = parseFloat(String(p.serving_quantity ?? '')) || 100;
  // Per-serving values when the product has them, otherwise scaled from per 100 g
  const per = (serving: string, per100: string) => num(n[serving]) ?? ((num(n[per100]) ?? 0) * sg) / 100;
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return {
    id: p.code ?? `off-${Date.now()}-${Math.random()}`,
    name: (p.product_name ?? '').trim() || 'Unknown',
    brand: p.brands?.split(',')[0]?.trim() ?? '',
    kcalPerServing: Math.round(per('energy-kcal_serving', 'energy-kcal_100g')),
    proteinPerServing: r1(per('proteins_serving', 'proteins_100g')),
    carbsPerServing: r1(per('carbohydrates_serving', 'carbohydrates_100g')),
    fatPerServing: r1(per('fat_serving', 'fat_100g')),
    serving: p.serving_size ?? `${sg} g`,
    servingGrams: sg,
    imageUrl: p.image_url ?? '',
  };
}

// ─── Search cache (least recently used, 10 queries) ────────────────────────────

const cache = new Map<string, FoodResult[]>();

function cacheGet(key: string): FoodResult[] | undefined {
  const val = cache.get(key);
  if (!val) return undefined;
  cache.delete(key);
  cache.set(key, val);
  return val;
}

function cacheSet(key: string, val: FoodResult[]) {
  cache.delete(key);
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, val);
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(tid);
  }
}

export type SearchError = 'timeout' | 'network';

export function searchErrorKind(err: unknown): SearchError {
  const e = err as { name?: string; message?: string } | null;
  return e?.name === 'AbortError' || e?.message?.includes('abort') ? 'timeout' : 'network';
}

export async function searchFoods(query: string, attempt = 0): Promise<FoodResult[]> {
  const cached = cacheGet(query);
  if (cached) return cached;
  try {
    const data = (await fetchJson(`${OFF_SEARCH}&search_terms=${encodeURIComponent(query)}`)) as { products?: OffProduct[] };
    const results = (data.products ?? [])
      .filter(p => (p.product_name ?? '').trim())
      .map(parseProduct);
    cacheSet(query, results);
    return results;
  } catch (err) {
    if (attempt < RETRIES) {
      await new Promise(r => setTimeout(r, RETRY_WAIT_MS));
      return searchFoods(query, attempt + 1);
    }
    throw err;
  }
}

export type BarcodeLookup =
  | { kind: 'found'; food: FoodResult }
  | { kind: 'missing' }
  | { kind: 'error' };

export async function lookupBarcode(barcode: string): Promise<BarcodeLookup> {
  try {
    const data = (await fetchJson(`${OFF_SITE}/api/v0/product/${encodeURIComponent(barcode)}.json`)) as {
      status?: number; product?: OffProduct;
    };
    if (data.status !== 1 || !data.product) return { kind: 'missing' };
    return { kind: 'found', food: parseProduct(data.product) };
  } catch (err) {
    return (err as Error | null)?.message === 'HTTP 404' ? { kind: 'missing' } : { kind: 'error' };
  }
}
