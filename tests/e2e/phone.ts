import { expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const api = 'http://127.0.0.1:54321';

export async function openPhone(page: Page, { profile = true } = {}) {
  const key = process.env.LOCAL_ANON_KEY;
  if (!key) throw new Error('Use npm run test:e2e to start disposable Supabase');

  const db = createClient(api, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const credentials = { email: crypto.randomUUID() + '@example.test', password: crypto.randomUUID() };
  const { data, error } = await db.auth.signUp(credentials);
  if (error || !data.session) throw error ?? new Error('Missing local session');
  const id = data.session.user.id;
  if (profile) {
    await db.from('profiles').insert({
      id, username: 'Runner', goal: 'muscle', activity_level: 'moderate',
    }).throwOnError();
  } else {
    // A phone that finished onboarding, but whose profile save never reached the server.
    await page.addInitScript(key => localStorage.setItem(key, 'true'), 'onboardingComplete_' + id);
  }

  // Keep the app's normal client and auth flow. Only Metro and local Auth/REST
  // can receive requests, even if the app's default deployment changes.
  const writes = { loseNextReply: false };
  await page.context().route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === 'http://127.0.0.1:8096') return route.continue();
    if (!url.hostname.endsWith('.supabase.co') || !/^\/(auth|rest)\/v1\//.test(url.pathname)) {
      return route.abort();
    }
    const headers = req.headers();
    if (headers.authorization === 'Bearer ' + headers.apikey) headers.authorization = 'Bearer ' + key;
    headers.apikey = key;
    const response = await route.fetch({ url: api + url.pathname + url.search, headers, maxRedirects: 0 });
    if (writes.loseNextReply && req.method() === 'POST' && url.pathname === '/rest/v1/workout_logs' && response.ok()) {
      writes.loseNextReply = false;
      return route.abort('connectionreset');
    }
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } });
  });

  const app = page.frameLocator('iframe[title="Redy"]');
  const button = (name: string | RegExp) => app.getByRole('button', { name, exact: true });
  const input = (name: string) => app.getByRole('textbox', { name, exact: true });
  const check = (name: string) => app.getByRole('checkbox', { name, exact: true });
  const train = async () => {
    await app.getByRole('tab', { name: 'Train' }).click();
    await expect(app.getByText('Recent sessions', { exact: true })).toBeVisible();
  };
  const reload = async () => {
    await page.reload();
    await expect(button('Account')).toBeVisible();
    await expect(app.getByText('Redy', { exact: true })).toBeHidden();
    await train();
  };
  const resume = button(/^Resume workout\./);
  const start = button('Start empty workout').last(); // pinned Train bar
  const log = async () => {
    await start.click();
    await input('Workout name').fill('Rail Press');
    await button('Add exercise').click();
    await input('Search exercises').fill('Bench');
    await button('Add Bench Press').click();
    await input('Set 1 weight in pounds').fill('95');
    await input('Set 1 reps').fill('8');
    await check('Log set 1').click();
    await expect(app.getByText('760 lbs', { exact: true })).toBeVisible();
  };

  await page.goto('/phone.html');
  await app.getByLabel('Email', { exact: true }).fill(credentials.email, { timeout: 40_000 });
  await app.getByLabel('Password', { exact: true }).fill(credentials.password);
  await button('Sign in').click();
  await expect(button('Account')).toBeVisible();
  await train();
  return { app, button, input, check, reload, resume, start, log, writes, db, id };
}
