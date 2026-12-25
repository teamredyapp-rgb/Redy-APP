import { expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

const api = 'http://127.0.0.1:54321';

/** The controls of one Redy tab, always inside the phone frame of /phone.html. */
export function phone(page: Page) {
  const app = page.frameLocator('iframe[title="Redy"]');
  const button = (name: string | RegExp) => app.getByRole('button', { name, exact: true });
  const input = (name: string) => app.getByRole('textbox', { name, exact: true });
  /** The title of a sheet or page. Each word is drawn on its own, so its text alone is not found. */
  const heading = (name: string) => app.getByRole('heading', { name, exact: true });
  const train = async () => {
    await app.getByRole('tab', { name: 'Train' }).click();
    await expect(app.getByText('Done lately', { exact: true })).toBeVisible();
  };
  /** Wait for a signed-in app, on first load, after a reload or in a new tab. */
  const ready = async () => {
    await expect(button('Account')).toBeVisible({ timeout: 40_000 });
    await expect(app.getByText('Redy', { exact: true })).toBeHidden();
  };
  const reload = async () => {
    await page.reload();
    await ready();
    await train();
  };
  const resume = button(/^Resume workout\./);
  const start = button('Start empty workout').last(); // pinned Train bar
  /** Types a number for the set on screen, on the app's own keypad. */
  const type = async (field: 'weight' | 'reps', value: string) => {
    await button(field === 'weight' ? /^Set \d+(, \w+ side)?, weight \S+ pounds$/ : /^Set \d+(, \w+ side)?, \d+ reps?$/).click();
    for (const key of value) await button(key).click();
  };
  const addLift = async (name: string) => {
    await button('Add a lift').click();
    await input('Search lifts').fill(name);
    await button(`Add ${name}`).click();
    await button('Done, 1 added').click();
  };
  /** Bench Press with three sets to do, the first one done. */
  const addBench = async () => {
    await addLift('Bench Press');
    await type('weight', '95');
    await type('reps', '8');
    await button('Log set 1').click();
    await expect(button('Log set 2')).toBeVisible();
  };
  const log = async () => {
    await start.click();
    await addBench();
    await expect(app.getByText('760 lb moved so far', { exact: true })).toBeVisible();
    await button(/ done\. All 1 lift$/).click();
    await button('Rename this workout').click();
    await input('Workout name').fill('Rail Press');
    await button('Save name').click();
    await expect(input('Workout name')).toBeHidden();
    await button('Back to set 2').click();
  };
  /** Saves the workout from the logger. */
  const finish = async () => {
    await button('Finish and save workout').click();
    await button('Save and finish').click();
  };
  return { page, app, button, input, heading, type, train, ready, reload, resume, start, addLift, addBench, log, finish };
}

/** `signIn: false` stops at the welcome screen, with an account ready in `credentials`. */
export async function openPhone(page: Page, { profile = true, name = 'Runner', signIn = true } = {}) {
  const key = process.env.LOCAL_ANON_KEY;
  if (!key) throw new Error('Use npm run test:e2e to start disposable Supabase');

  const db = createClient(api, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const credentials = { email: crypto.randomUUID() + '@example.test', password: crypto.randomUUID() };
  const { data, error } = await db.auth.signUp(credentials);
  if (error || !data.session) throw error ?? new Error('Missing local session');
  const id = data.session.user.id;
  if (profile) {
    await db.from('profiles').insert({
      id, username: name, goal: 'muscle', activity_level: 'moderate',
    }).throwOnError();
  } else {
    // A phone that finished onboarding, but whose profile save never reached the server.
    await page.addInitScript(key => localStorage.setItem(key, 'true'), 'onboardingComplete_' + id);
  }

  // Keep the app's normal client and auth flow. Only Metro and local Supabase
  // can receive requests, even if the app's default deployment changes.
  // `offline` cuts Supabase only: like a phone with no signal, the app itself still opens.
  // `loseNextReply` names a table: the next row for it is saved, and the phone never hears so.
  const net = { offline: false, loseNextReply: '', subscriptions: 0 };
  await page.context().route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === 'http://127.0.0.1:8096') return route.continue();
    if (!url.hostname.endsWith('.supabase.co') || !/^\/(auth|rest)\/v1\//.test(url.pathname)) {
      return route.abort();
    }
    if (net.offline) return route.abort('internetdisconnected');
    const headers = req.headers();
    if (headers.authorization === 'Bearer ' + headers.apikey) headers.authorization = 'Bearer ' + key;
    headers.apikey = key;
    const response = await route.fetch({ url: api + url.pathname + url.search, headers, maxRedirects: 0 });
    if (net.loseNextReply && req.method() === 'POST' && url.pathname === '/rest/v1/' + net.loseNextReply && response.ok()) {
      net.loseNextReply = '';
      return route.abort('connectionreset');
    }
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } });
  });

  // Realtime is a WebSocket, which the route above never sees. Send it to local Realtime too.
  await page.context().routeWebSocket(url => url.hostname.endsWith('.supabase.co'), ws => {
    if (net.offline) return void ws.close();
    const url = new URL(ws.url());
    url.protocol = 'ws:';
    url.host = '127.0.0.1:54321';
    url.searchParams.set('apikey', key);
    const local = new WebSocket(url);
    const waiting: string[] = [];
    local.onopen = () => waiting.splice(0).forEach(message => local.send(message));
    local.onmessage = event => {
      const text = String(event.data);
      // Changes made before this arrives are never pushed to this tab.
      if (text.includes('Subscribed to PostgreSQL')) net.subscriptions += 1;
      ws.send(text);
    };
    local.onclose = local.onerror = () => { void ws.close(); };
    ws.onMessage(message => {
      const text = String(message);
      if (local.readyState === WebSocket.OPEN) local.send(text); else waiting.push(text);
    });
    ws.onClose(() => local.close());
  });

  const ui = phone(page);
  await page.goto('/phone.html');
  await expect(ui.button('I have an account')).toBeVisible({ timeout: 40_000 });
  if (signIn) {
    await ui.button('I have an account').click();
    await ui.input('Email').fill(credentials.email);
    await ui.input('Password').fill(credentials.password);
    await ui.button('Sign in').click();
    await ui.ready();
    await ui.train();
  }
  return { ...ui, net, db, id, name, credentials };
}
